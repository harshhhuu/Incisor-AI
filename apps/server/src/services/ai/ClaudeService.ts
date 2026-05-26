import type { CorrelationData } from "@incisor/types";
import Anthropic from "@anthropic-ai/sdk";
import { env } from "../../config/env.js";

export class ClaudeService {
  /**
   * Generates a dynamic Root Cause Analysis (RCA) report.
   * Connects to Claude Sonnet if ANTHROPIC_API_KEY is available,
   * otherwise falls back to a high-quality local offline generator.
   */
  async *generateRca(correlationData: CorrelationData): AsyncGenerator<string> {
    const apiKey = env.ANTHROPIC_API_KEY;
    if (apiKey && apiKey !== "mock" && !apiKey.startsWith("mock_")) {
      try {
        const anthropic = new Anthropic({ apiKey });
        const stream = await anthropic.messages.create({
          model: "claude-3-5-sonnet-20241022",
          max_tokens: 1500,
          temperature: 0.15,
          system: "You are IncisorAI, an expert Site Reliability Engineer (SRE). Analyze the correlation data and output a premium, highly structured markdown root cause analysis (RCA) report. Be concise, technical, and precise. Use the format requested by the SRE team.",
          messages: [
            {
              role: "user",
              content: `Analyze this incident correlation data and generate a detailed SRE RCA report:
              
              Incident: ${JSON.stringify(correlationData.incident)}
              Commits: ${JSON.stringify(correlationData.commits)}
              Alerts: ${JSON.stringify(correlationData.alerts)}
              Slack: ${JSON.stringify(correlationData.slack)}
              Metrics: ${JSON.stringify(correlationData.metrics)}
              Confidence Score: ${correlationData.confidenceScore}
              
              Return a structured markdown response with:
              1. Executive Summary (include status, occurrences, and overall verdict)
              2. Timeline (precise chronological order of detections and alerts)
              3. Likely Root Cause (hypothesis backed by metric signals and commit risks)
              4. Impacted Systems
              5. Suspected Commits (with risk scores and rationale)
              6. Remediation Suggestions (immediate actions and long-term preventions)
              
              Do not include conversational filler. Start directly with markdown headers.`
            }
          ],
          stream: true
        });

        for await (const chunk of stream) {
          if (chunk.type === "content_block_delta" && chunk.delta && "text" in chunk.delta) {
            yield chunk.delta.text;
          }
        }
        return;
      } catch (error) {
        console.error("[ClaudeService] Real Anthropic generation failed, falling back to local offline RCA:", error);
      }
    }

    // Offline / Mock fallback
    yield this.localRca(correlationData);
  }

  /**
   * Custom Local Semantic SQL Compiler (NLP Engine).
   * Parses natural language questions into syntactically valid SQLite / Coral SQL queries.
   * Completely local, offline, in-memory, and zero-cost.
   */
  async generateSql(
    prompt: string,
    schema: Array<{ name: string; columns: Array<{ name: string; type: string }> }>
  ): Promise<string> {
    const promptLower = prompt.toLowerCase().trim();

    // 1. Detect target table from dynamic schemas
    let targetTable: string | null = null;
    let maxMatchScore = 0;

    for (const table of schema) {
      const tableName = table.name.toLowerCase();
      let score = 0;

      if (promptLower.includes(tableName)) {
        score += 15;
      } else {
        // Match table sub-segments (e.g. "commits" matches "github.commits")
        const parts = tableName.split(/[._]/);
        for (const part of parts) {
          if (part.length > 2 && promptLower.includes(part)) {
            score += 5;
          }
        }
      }

      if (score > maxMatchScore) {
        maxMatchScore = score;
        targetTable = table.name;
      }
    }

    // Default target table fallback
    if (!targetTable || maxMatchScore === 0) {
      targetTable = "incidents";
    }

    const matchedTableSchema = schema.find((t) => t.name === targetTable);
    const columns = matchedTableSchema ? matchedTableSchema.columns.map((c) => c.name) : [];

    // 2. Select columns extraction (e.g. "show id and title")
    let selectFields = "*";
    if (columns.length > 0) {
      const foundCols = columns.filter((col) => {
        const colLower = col.toLowerCase();
        if (colLower.length <= 2) return false;
        
        // Match if mentioned as an isolated word in the select context
        const regex = new RegExp(`\\b${colLower}\\b`);
        return regex.test(promptLower);
      });

      if (foundCols.length > 0) {
        selectFields = foundCols.join(", ");
      }
    }

    // 3. Dynamic Filter & Condition extraction (WHERE clause)
    const whereConditions: string[] = [];

    if (matchedTableSchema) {
      for (const col of matchedTableSchema.columns) {
        const colLower = col.name.toLowerCase();

        if (promptLower.includes(colLower)) {
          // A: Greater than logic
          const gtMatch = promptLower.match(new RegExp(`${colLower}\\s*(is\\s+)?(greater\\s+than|>)\\s*(\\d+)`));
          if (gtMatch) {
            whereConditions.push(`${col.name} > ${gtMatch[3]}`);
            continue;
          }

          // B: Less than logic
          const ltMatch = promptLower.match(new RegExp(`${colLower}\\s*(is\\s+)?(less\\s+than|<)\\s*(\\d+)`));
          if (ltMatch) {
            whereConditions.push(`${col.name} < ${ltMatch[3]}`);
            continue;
          }

          // C: Direct equality matcher
          const eqMatch = promptLower.match(new RegExp(`${colLower}\\s*(is|=|equals)\\s*['"]?([a-zA-Z0-9_-]+)['"]?`));
          if (eqMatch) {
            const value = eqMatch[2];
            // Filter out query keywords
            if (value !== "greater" && value !== "less") {
              const isNumeric = col.type.toLowerCase().includes("int") || col.type.toLowerCase().includes("number");
              const quote = isNumeric ? "" : "'";
              whereConditions.push(`${col.name} = ${quote}${value}${quote}`);
              continue;
            }
          }
        }
      }
    }

    // 4. Supply robust defaults for dynamic third-party demo sources (like github)
    if (targetTable === "github.commits") {
      if (!whereConditions.some((c) => c.toLowerCase().includes("owner"))) {
        whereConditions.push("owner = 'harshhhuu'");
      }
      if (!whereConditions.some((c) => c.toLowerCase().includes("repo"))) {
        whereConditions.push("repo = 'Incisor-AI'");
      }
    }

    // 5. Order clause compilation
    let orderClause = "";
    if (promptLower.includes("latest") || promptLower.includes("recent") || promptLower.includes("newest")) {
      if (columns.includes("last_seen")) {
        orderClause = " ORDER BY last_seen DESC";
      } else if (columns.includes("timestamp")) {
        orderClause = " ORDER BY timestamp DESC";
      } else if (columns.includes("deployed_at")) {
        orderClause = " ORDER BY deployed_at DESC";
      }
    }

    // 6. Limit clause compilation
    let limitClause = "";
    const limitMatch = promptLower.match(/(limit|first|top)\s*(\d+)/);
    if (limitMatch) {
      limitClause = ` LIMIT ${limitMatch[2]}`;
    } else if (targetTable.startsWith("github.") || targetTable.startsWith("slack.")) {
      // Protect remote API calls from overloading
      limitClause = " LIMIT 5";
    }

    const whereClause = whereConditions.length > 0 ? ` WHERE ${whereConditions.join(" AND ")}` : "";
    return `SELECT ${selectFields} FROM ${targetTable}${whereClause}${orderClause}${limitClause};`;
  }

  /**
   * Complete Offline RCA generator output.
   */
  private localRca(data: CorrelationData) {
    const commit = data.commits[0];
    const metric = data.metrics[0];
    return `## Executive Summary

${data.incident.title} is currently **${data.incident.status}** with ${data.incident.occurrences.toLocaleString()} observed events. Cross-source correlation found ${data.commits.length} suspected commit(s), ${data.alerts.length} alert(s), ${data.slack.length} Slack message(s), and ${data.metrics.length} metric anomaly/anomalies.

## Timeline

- ${data.incident.firstSeen}: first detected in ${data.incident.service}
- ${data.alerts[0]?.timestamp ?? data.incident.firstSeen}: alert fan-out began
- ${data.slack[0]?.timestamp ?? data.incident.lastSeen}: incident channel discussion captured

## Likely Root Cause

The leading hypothesis is a deploy-related regression${commit ? ` around \`${commit.sha}\` (${commit.message})` : ""}. ${metric ? `The strongest metric signal is \`${metric.metric}\`, which moved from ${metric.baseline}${metric.unit} to ${metric.observed}${metric.unit}.` : ""}

## Impacted Systems

- ${data.incident.service}
- ${data.incident.owner}

## Suspected Commits

${data.commits.map((item) => `- \`${item.sha}\` in ${item.repo}: ${item.message} (${Math.round(item.riskScore * 100)}% risk)`).join("\n") || "- No high-confidence commit match yet."}

## Remediation Suggestions

- Roll back or feature-flag the highest-risk change.
- Keep PagerDuty and Datadog alerts linked to the incident record.
- Add regression coverage around the failing path before redeploying.

<details>
<summary>Confidence</summary>

Overall confidence: **${Math.round(data.confidenceScore * 100)}%** based on source coverage and commit risk.

</details>`;
  }
}

export const claudeService = new ClaudeService();
