import { wantsRepos } from "../integrations/PublicRepos.js";
import type { CorrelationData, Incident, SourceHealth } from "@incisor/types";
import { coralService } from "../coral/CoralService.js";
import { nlpEngine } from "./NlpEngine.js";
import { kubernetesService } from "../k8s/KubernetesService.js";
import { sentryService } from "../integrations/SentryService.js";
import { pineconeService } from "../integrations/PineconeService.js";

// ─── Types ───────────────────────────────────────────────────────────────────

export type CardType = "war-room" | "query-result" | "status" | "source-health" | "rca" | "proactive-revert" | "k8s-pod-status" | "sentry-trace" | "pinecone-memory";

export type ChatCard = {
  type: CardType;
  props: Record<string, unknown>;
};

export type ChatResponse = {
  text: string;
  card?: ChatCard;
};

type Intent = "war-room" | "query" | "status" | "rca" | "source-health" | "anomalies" | "k8s-pod-status" | "create-ticket" | "fetch-stack-trace" | "search-memory" | "general";

// ─── Intent Scoring Rules ────────────────────────────────────────────────────

const intentRules: { intent: Intent; keywords: string[]; boost: number }[] = [
  {
    intent: "fetch-stack-trace",
    keywords: ["sentry", "stack trace", "code", "where is the error", "trace", "stacktrace", "sentry trace", "error line", "crash line"],
    boost: 16
  },
  {
    intent: "search-memory",
    keywords: ["pinecone", "past incidents", "happened before", "memory", "history", "corporate memory", "vector search", "similar incidents", "similar errors"],
    boost: 16
  },
  {
    intent: "k8s-pod-status",
    keywords: ["kubernetes", "k8s", "pods", "pod", "container", "infrastructure", "restart pod"],
    boost: 14
  },
  {
    intent: "anomalies",
    keywords: ["anomaly", "anomalies", "watcher", "bad deploy", "bad-deploy", "suspect", "correlate", "scan", "revert"],
    boost: 14
  },
  {
    intent: "war-room",
    keywords: ["war room", "warroom", "declare incident", "escalate", "page team", "outage", "sev1", "sev-1", "p0", "emergency"],
    boost: 12
  },
  {
    intent: "rca",
    keywords: ["root cause", "rca", "why did", "explain", "what caused", "post-mortem", "postmortem", "analyze"],
    boost: 10
  },
  {
    intent: "source-health",
    keywords: ["source health", "sources", "connections", "integrations", "coral status", "is coral", "health check"],
    boost: 10
  },
  {
    intent: "status",
    keywords: ["status", "overview", "how many", "summary", "how is", "is everything", "dashboard", "incident count"],
    boost: 8
  },
  {
    intent: "query",
    keywords: ["show", "list", "find", "what are", "get", "select", "fetch", "query", "search for", "look up", "commits", "alerts", "metrics"],
    boost: 6
  }
];

// ─── Service ─────────────────────────────────────────────────────────────────

export class ChatNlpService {

  /**
   * Primary entry point: classifies intent and dispatches to the appropriate handler.
   */
  async process(message: string): Promise<ChatResponse> {
    const intent = this.classifyIntent(message);

    switch (intent) {
      case "anomalies":
        return this.handleAnomalies();
      case "war-room":
        return this.handleWarRoom(message);
      case "query":
        return this.handleQuery(message);
      case "status":
        return this.handleStatus();
      case "rca":
        return this.handleRca(message);
      case "source-health":
        return this.handleSourceHealth();
      case "k8s-pod-status":
        return this.handleK8sPodStatus();
      case "create-ticket":
        return this.handleCreateTicket(message);
      case "fetch-stack-trace":
        return this.handleFetchStackTrace();
      case "search-memory":
        return this.handleSearchMemory(message);
      default:
        return await this.handleGeneral(message);
    }
  }

  // ─── Intent Classifier ───────────────────────────────────────────────────

  private classifyIntent(message: string): Intent {
    if(wantsRepos(message)) return "query";
    const lower = message.toLowerCase();
    let bestIntent: Intent = "general";
    let bestScore = 0;

    for (const rule of intentRules) {
      let score = 0;
      for (const keyword of rule.keywords) {
        if (lower.includes(keyword)) {
          score += rule.boost;
        }
      }
      if (score > bestScore) {
        bestScore = score;
        bestIntent = rule.intent;
      }
    }

    if (lower.includes("ticket") || lower.includes("linear") || lower.includes("jira") || lower.includes("bug")) {
      return "create-ticket" as any;
    }

    return bestIntent;
  }

  // ─── Intent Handlers ─────────────────────────────────────────────────────

  private async handleWarRoom(message: string): Promise<ChatResponse> {
    // Extract incident context from the message
    const incidents = await coralService.listIncidents();
    const criticalIncidents = incidents.filter(i=>["open","investigating"].includes(i.status)).filter((i) => i.severity === "critical");

    // Try to match a specific incident from the message
    const lower = message.toLowerCase();
    let targetIncident: Incident | undefined = incidents.find((i) =>
      lower.includes(i.id.toLowerCase()) || lower.includes(i.service.toLowerCase()) || lower.includes(i.title.toLowerCase().split(" ")[0]!)
    );

    // Default to the most recent critical incident
    if (!targetIncident && criticalIncidents.length > 0) {
      targetIncident = criticalIncidents[0];
    }
    if (!targetIncident) {
      targetIncident = incidents[0];
    }

    if (!targetIncident) return {text:"No incident is available for a war room."};
    const severity = targetIncident?.severity ?? "high";
    const title = targetIncident?.title ?? "Production Incident";
    const service = targetIncident?.service ?? "unknown-service";
    const occurrences = targetIncident?.occurrences ?? 0;

    return {
      text: `🚨 **War room proposal.** I've identified a ${severity} incident in \`${service}\` with ${occurrences.toLocaleString()} occurrences. Ready to declare an incident channel and notify the team.`,
      card: {
        type: "war-room",
        props: {
          incidentId: targetIncident?.id ?? "unknown",
          title,
          severity,
          service,
          occurrences,
          status: targetIncident?.status ?? "open"
        }
      }
    };
  }

  private async handleQuery(message: string): Promise<ChatResponse> {
    try {
      const schema = await coralService.schemaForPrompt(message);
      const sql = await nlpEngine.generateSql(message, schema);

      const result = await coralService.executeQuery(sql, 5000);

      return {
        text: `📊 Found **${result.rows.length} result(s)** in ${result.durationMs}ms. ${result.cached ? "(cached)" : "(fresh)"}`,
        card: {
          type: "query-result",
          props: {
            query: sql,
            columns: result.columns.slice(0, 6),
            rows: wantsRepos(message)?result.rows:result.rows.slice(0, 8),
            totalRows: result.rows.length,
            durationMs: result.durationMs,
            cached: result.cached
          }
        }
      };
    } catch (error) {
      return {
        text: `❌ Query failed: ${error instanceof Error ? error.message : "Unknown error"}. Try rephrasing your question.`
      };
    }
  }

  private async handleStatus(): Promise<ChatResponse> {
    const incidents = await coralService.listIncidents();
    const bySeverity = {
      critical: incidents.filter((i) => i.severity === "critical").length,
      high: incidents.filter((i) => i.severity === "high").length,
      medium: incidents.filter((i) => i.severity === "medium").length,
      low: incidents.filter((i) => i.severity === "low").length
    };
    const byStatus = {
      open: incidents.filter((i) => i.status === "open").length,
      investigating: incidents.filter((i) => i.status === "investigating").length,
      mitigated: incidents.filter((i) => i.status === "mitigated").length,
      resolved: incidents.filter((i) => i.status === "resolved").length
    };
    const totalOccurrences = incidents.reduce((sum, i) => sum + i.occurrences, 0);

    return {
      text: `📋 **${incidents.length} incidents** with ${totalOccurrences.toLocaleString()} total occurrences. ${bySeverity.critical} critical, ${bySeverity.high} high.`,
      card: {
        type: "status",
        props: { bySeverity, byStatus, total: incidents.length, totalOccurrences }
      }
    };
  }

  private async handleRca(message: string): Promise<ChatResponse> {
    const incidents = await coralService.listIncidents();
    const lower = message.toLowerCase();

    // Try to find a specific incident mentioned
    let target = incidents.find((i) =>
      lower.includes(i.id.toLowerCase()) || lower.includes(i.service.toLowerCase()) || lower.includes(i.title.toLowerCase().split(" ")[0]!)
    );
    if (!target) target = incidents[0];
    if (!target) return { text: "No incidents found to analyze." };

    const correlation = await coralService.correlateIncident(target.id);
    let rca = "";
    for await (const chunk of nlpEngine.generateRca(correlation)) {
      rca += chunk;
    }

    return {
      text: `🧠 Generated root cause analysis for **${target.title}** (confidence: ${Math.round(correlation.confidenceScore * 100)}%).`,
      card: {
        type: "rca",
        props: {
          incidentId: target.id,
          title: target.title,
          severity: target.severity,
          confidence: Math.round(correlation.confidenceScore * 100),
          markdown: rca
        }
      }
    };
  }

  private async handleK8sPodStatus(): Promise<ChatResponse> {
    const pods = await kubernetesService.listPods("default");
    const running = pods.filter((p: any) => p.status === "Running").length;
    const failing = pods.length - running;

    return {
      text: `☸️ Found **${pods.length} pods** in the default namespace. ${failing > 0 ? `⚠️ ${failing} pod(s) are failing or restarting.` : "All pods are running smoothly."}`,
      card: {
        type: "k8s-pod-status",
        props: {
          pods
        }
      }
    };
  }

  private async handleSourceHealth(): Promise<ChatResponse> {
    if(process.env.INCISOR_OFFLINE==="true") return {text:"Local workspace connected. External sources are disabled in this preview."};
    const sources = await coralService.checkSourceHealth();
    const healthy = sources.filter((s) => s.healthy).length;
    const unhealthy = sources.filter((s) => !s.healthy).length;

    return {
      text: `🔌 **${healthy}/${sources.length} sources online.** ${unhealthy > 0 ? `⚠️ ${unhealthy} source(s) degraded.` : "All systems operational."}`,
      card: {
        type: "source-health",
        props: {
          sources: sources.map((s) => ({
            name: s.source,
            healthy: s.healthy,
            latencyMs: s.latencyMs,
            message: s.message
          }))
        }
      }
    };
  }

  private async handleAnomalies(): Promise<ChatResponse> {
    try {
      const correlationSql = `
        SELECT 
          i.id as incident_id,
          i.title as incident_title,
          i.service,
          i.severity,
          i.occurrences,
          c.sha,
          c.message as commit_message,
          c.author,
          c.repo,
          c.deployed_at,
          c.risk_score,
          a.source as alert_source,
          a.title as alert_title,
          a.severity as alert_severity,
          a.timestamp as alert_timestamp
        FROM commits c
        JOIN incidents i ON c.incident_id = i.id
        JOIN alerts a ON a.id = (
          SELECT id FROM alerts WHERE incident_id = i.id AND status NOT IN ('closed','resolved')
          ORDER BY timestamp DESC, id LIMIT 1
        )
        WHERE i.severity IN ('critical', 'high')
          AND c.risk_score > 0.7
          AND i.status IN ('open', 'investigating')
        ORDER BY c.risk_score DESC
        LIMIT 5
      `;

      const result = await coralService.executeQuery(correlationSql, 5000);

      if (!result.rows || result.rows.length === 0) {
        return {
          text: `🔍 **Anomaly Scan Complete:** No matching high-risk deployments were found.`
        };
      }

      const topRow = result.rows[0];
      if (!topRow) {
        return {
          text: `🔍 **Anomaly Scan Complete:** No matching high-risk deployments were found.`
        };
      }
      
      const confidencePercent = Math.round(Number(topRow.risk_score) * 100);

      let text = `🔍 **Anomaly Scan Complete:** I detected **${result.rows.length} high-risk deployment correlation(s)** between commits and alerts on active incidents.\n\n`;
      text += `🚨 **Primary Threat:** Commit \`${String(topRow.sha).slice(0, 7)}\` by **${topRow.author}** in \`${topRow.repo}\` has a **${confidencePercent}% risk score** and correlates directly with active incident **"${topRow.incident_title}"**.\n\n`;

      if (result.rows.length > 1) {
        text += `⚠️ **Other Suspicious Deploys Found:**\n`;
        for (let i = 1; i < result.rows.length; i++) {
          const row = result.rows[i];
          if (!row) continue;
          text += `• \`${String(row.sha).slice(0, 7)}\` in \`${row.repo}\` by ${row.author} (Risk: ${Math.round(Number(row.risk_score) * 100)}%) — correlates with active incident *${row.incident_title}*\n`;
        }
      }

      return {
        text,
        card: {
          type: "proactive-revert",
          props: {
            incidentId: String(topRow.incident_id),
            incidentTitle: String(topRow.incident_title),
            severity: String(topRow.severity),
            service: String(topRow.service),
            occurrences: Number(topRow.occurrences),
            sha: String(topRow.sha),
            commitMessage: String(topRow.commit_message),
            author: String(topRow.author),
            repo: String(topRow.repo),
            riskScore: Number(topRow.risk_score),
            alertSource: String(topRow.alert_source),
            alertTitle: String(topRow.alert_title),
            confidencePercent
          }
        }
      };
    } catch (error) {
      return {
        text: `❌ Anomaly scan failed: ${error instanceof Error ? error.message : "Unknown error"}`
      };
    }
  }

  private async handleGeneral(message: string): Promise<ChatResponse> {
    return {
      text: await nlpEngine.generateGeneralResponse(message)
    };
  }

  private async handleCreateTicket(input?: string): Promise<ChatResponse> {
    const incidents = await coralService.listIncidents();
    const criticalIncidents = incidents.filter(i=>["open","investigating"].includes(i.status)).filter(i => i.severity === "critical");
    const lower = input?.toLowerCase() ?? "";
    const targetIncident = incidents.find(i=>lower.includes(i.id.toLowerCase()) || lower.includes(i.service.toLowerCase())) ??
      (lower.includes("critical") ? criticalIncidents[0] : incidents[0]);

    if (!targetIncident) {
      return { text: "No active incidents found to create a ticket for." };
    }

    const title = targetIncident.title;
    const severity = targetIncident.severity;
    const service = targetIncident.service;
    
    // Auto-generate RCA context for the ticket
    const correlation = await coralService.correlateIncident(targetIncident.id);
    let rcaSummary = "";
    try {
      // For speed in hackathon demo, we just use a brief summary based on confidence
      const highestRiskDeploy = correlation.commits.sort((a, b) => b.riskScore - a.riskScore)[0];
      rcaSummary = `Correlation confidence (${Math.round(correlation.confidenceScore * 100)}%) for ${service}.\n\nSource: ${highestRiskDeploy?.repo ?? "unknown"}\nCommit: ${highestRiskDeploy?.sha?.slice(0, 7) ?? "unknown"}`;
    } catch {
      rcaSummary = "No detailed RCA available.";
    }

    const description = `**Incident ID:** ${targetIncident.id}\n**Severity:** ${severity.toUpperCase()}\n**Service:** ${service}\n\n**RCA Summary:**\n${rcaSummary}`;

    return {
      text: "I've drafted a bug ticket based on the latest incident. Review the details below and click **Create** to sync it to Linear.",
      card: {
        type: "create-ticket" as any,
        props: {
          incidentId: targetIncident.id,
          title: `[${severity.toUpperCase()}] ${title}`,
          description,
          service,
          severity
        }
      }
    };
  }

  private async handleFetchStackTrace(): Promise<ChatResponse> {
    try {
      const issue = await sentryService.getLatestIssue();
      const inAppFrame = issue.stacktrace.find(f => f.inApp) || issue.stacktrace[0];
      return {
        text: `🔍 **Sentry Stack Trace:** Retrieved latest unresolved exception for **${issue.project}**. Found code file \`${inAppFrame?.filename || "unknown"}\` at line **${inAppFrame?.lineNumber || 0}**.`,
        card: {
          type: "sentry-trace",
          props: {
            issue
          }
        }
      };
    } catch (error: any) {
      return {
        text: `❌ Failed to fetch Sentry stack trace: ${error.message}`
      };
    }
  }

  private async handleSearchMemory(message: string): Promise<ChatResponse> {
    try {
      const result = await pineconeService.searchPastIncidents(message);
      return {
        text: `🧠 **Pinecone Vector Search:** Queried corporate memory database for context. Found **${result.matches.length} highly similar historical incident(s)**.`,
        card: {
          type: "pinecone-memory",
          props: {
            result
          }
        }
      };
    } catch (error: any) {
      return {
        text: `❌ Failed to query Pinecone corporate memory: ${error.message}`
      };
    }
  }
}

export const chatNlpService = new ChatNlpService();
