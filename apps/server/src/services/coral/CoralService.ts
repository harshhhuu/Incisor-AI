import { publicRepos, runRepos, wantsRepos } from "../integrations/PublicRepos.js";
import type { CorrelationData, Incident, SourceHealth, SqlResult } from "@incisor/types";
import { assertSafeSql } from "@incisor/shared";
import { sqlite } from "../../db/client.js";
import { env } from "../../config/env.js";
import { cache } from "../cache/MemoryCache.js";

const sourceNames: SourceHealth["source"][] = ["Sentry", "GitHub", "PagerDuty", "Datadog", "Slack", "Coral"];

import { execFile } from "child_process";
import { promisify } from "util";
import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";

const execFileAsync = promisify(execFile);

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function getCoralExePath(): string {
  const candidates = [
    path.resolve(__dirname, "../../../../coral.exe"),
    path.resolve(process.cwd(), "coral.exe"),
    path.resolve(process.cwd(), "../../coral.exe"),
    "c:\\Sid\\Coral\\Incisor-AI\\coral.exe"
  ];

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      console.log(`[CoralService] Found Coral CLI at: ${candidate}`);
      return candidate;
    }
  }

  console.warn("[CoralService] Coral CLI not found in candidate paths. Falling back to default 'coral'.");
  return "coral";
}

const CORAL_PATH = getCoralExePath();

let hasCoralCli: boolean | null = null;
async function checkCoralCli(): Promise<boolean> {
  if (process.env.INCISOR_OFFLINE === "true") return false;
  if (hasCoralCli !== null) return hasCoralCli;
  try {
    // Run version check using execFileAsync (doesn't spawn a shell and handles paths with spaces)
    await execFileAsync(CORAL_PATH, ["--version"], {timeout: 2500});
    hasCoralCli = true;
  } catch (e) {
    console.error("Coral CLI check failed:", e);
    hasCoralCli = false;
  }
  return hasCoralCli;
}

export class CoralService {
  async executeQuery(query: string, timeoutMs = 4500, bypassCache = false): Promise<SqlResult> {
    const safeQuery = assertSafeSql(query);
    const key = `sql:${safeQuery}`;
    const started = performance.now();
    const cacheTtl = bypassCache ? 0 : 30_000;
    const result = await cache.dedupe(key, cacheTtl, async () => {
      if (/\bfrom\s+github\.public_repositories\b/i.test(safeQuery)) {
        if(process.env.INCISOR_OFFLINE==="true" && process.env.PUBLIC_GITHUB!=="true") throw new Error("GitHub is disabled in offline mode.");
        return runRepos(safeQuery);
      }
      if (env.CORAL_SQL_ENDPOINT && process.env.INCISOR_OFFLINE !== "true") {
        return this.executeRemoteCoral(safeQuery, timeoutMs);
      }
      
      // Smart query routing: Route to Coral CLI if querying virtual Coral data (e.g. github., slack., etc.),
      // otherwise fallback to the local SQLite database.
      const coralPrefixes = ["github.", "slack.", "pagerduty.", "datadog.", "sentry.", "linear.", "jira.", "buildkite."];
      const queryLower = safeQuery.toLowerCase();
      const isCoralQuery = coralPrefixes.some(prefix => queryLower.includes(prefix));
      
      if (isCoralQuery && await checkCoralCli()) {
        return this.executeCoralCli(safeQuery, timeoutMs);
      }
      
      return this.executeLocalSql(safeQuery, timeoutMs);
    });

    const durationMs = Math.round(performance.now() - started);

    return {
      ...result.value,
      durationMs,
      cached: result.cached
    };
  }

  async listIncidents(): Promise<Incident[]> {
    const result = await this.executeQuery(
      "select id, title, service, severity, status, first_seen as firstSeen, last_seen as lastSeen, occurrences, owner, fingerprint from incidents where datetime(last_seen) > datetime('now', '-2 hours') or status in ('open', 'investigating') order by last_seen desc",
      4500,
      true
    );
    return result.rows as Incident[];
  }

  async correlateIncident(incidentId: string): Promise<CorrelationData> {
    const [incidentResult, commits, alerts, slack, metrics, sources] = await Promise.all([
      this.executeQuery(
        `select id, title, service, severity, status, first_seen as firstSeen, last_seen as lastSeen, occurrences, owner, fingerprint from incidents where id = '${incidentId}' limit 1`
      ),
      this.executeQuery(`select sha, message, author, repo, deployed_at as deployedAt, risk_score as riskScore, url from commits where incident_id = '${incidentId}' order by risk_score desc`),
      this.executeQuery(`select id, source, title, severity, timestamp, status from alerts where incident_id = '${incidentId}' order by timestamp asc`),
      this.executeQuery(`select id, channel, author, text, timestamp, sentiment from slack_messages where incident_id = '${incidentId}' order by timestamp asc`),
      this.executeQuery(`select metric, service, baseline, observed, unit, timestamp from metric_anomalies where incident_id = '${incidentId}' order by timestamp asc`),
      this.checkSourceHealth()
    ]);

    const incident = incidentResult.rows[0] as Incident | undefined;
    if (!incident) throw new Error("Incident not found");

    const topRisk = Math.max(0, ...(commits.rows.map((row) => Number(row.riskScore)) ?? [0]));
    const sourceCoverage = [commits.rows, alerts.rows, slack.rows, metrics.rows].filter((rows) => rows.length > 0).length / 4;

    return {
      incident,
      commits: commits.rows as CorrelationData["commits"],
      alerts: alerts.rows as CorrelationData["alerts"],
      slack: slack.rows as CorrelationData["slack"],
      metrics: metrics.rows as CorrelationData["metrics"],
      confidenceScore: Math.round((topRisk * 0.55 + sourceCoverage * 0.45) * 100) / 100,
      sources
    };
  }

  schemaForPrompt(prompt: string) {
    if(wantsRepos(prompt)) return Promise.resolve([publicRepos]);
    const remote = /\b(github|slack|pagerduty|sentry|buildkite|repositories|repos|pulls|issues|channels|users|builds)\b/i.test(prompt);
    return this.discoverSchema(remote);
  }

  async discoverSchema(includeVirtual = true): Promise<Array<{ name: string; columns: Array<{ name: string; type: string }> }>> {
    // 1. Get local SQLite schema
    const tables = await this.executeLocalSql("select name from sqlite_master where type = 'table' order by name", 1000);
    const sqliteSchema = await Promise.all(
      tables.rows.map(async (row) => {
        const name = String(row.name);
        const columns = await this.executeLocalSql(`select name, type from pragma_table_info('${name}')`, 1000);
        return {
          name,
          columns: columns.rows.map((c: any) => ({
            name: String(c.name),
            type: String(c.type)
          }))
        };
      })
    );

    if(process.env.INCISOR_OFFLINE!=="true" || process.env.PUBLIC_GITHUB==="true") sqliteSchema.push(publicRepos);
    // 2. If Coral CLI is active, query core virtual tables from Coral
    const hasCli = includeVirtual && await checkCoralCli();
    if (hasCli) {
      try {
        const virtualTables = [
          "github.commits",
          "github.issues",
          "github.pulls",
          "github.repos",
          "github.repositories",
          "github.user_repos",
          "slack.channels",
          "slack.messages",
          "slack.users",
          "pagerduty.incidents",
          "sentry.issues",
          "buildkite.builds"
        ];
        const coralSchemaResults = await Promise.all(
          virtualTables.map(async (vTable) => {
            try {
              const [schema, name] = vTable.split(".");
              const colResult = await this.executeCoralCli(
                `select column_name, data_type from information_schema.columns where table_schema = '${schema}' and table_name = '${name}'`,
                2500
              );
              if (!colResult.rows || colResult.rows.length === 0) return null;
              const columns = colResult.rows.map((row: any) => ({
                name: String(row.column_name),
                type: String(row.data_type)
              }));
              return { name: vTable, columns };
            } catch {
              return null; // Skip if source is not added/configured in Coral
            }
          })
        );
        const coralSchema = coralSchemaResults.filter((item): item is { name: string; columns: { name: string; type: string }[] } => 
          item !== null && item.columns.length > 0
        );
        return [...sqliteSchema, ...coralSchema];
      } catch (error) {
        console.error("Failed to fetch Coral virtual schema:", error);
      }
    }

    return sqliteSchema;
  }

  async checkSourceHealth(): Promise<SourceHealth[]> {
    if(process.env.INCISOR_OFFLINE==="true") return [];
    return Promise.all(
      sourceNames.map(async (source) => {
        const started = performance.now();
        try {
          if (source === "Coral") {
            if (env.CORAL_SQL_ENDPOINT) await this.executeRemoteCoral("select 1 as ok", 2500);
            else if (!await checkCoralCli()) throw new Error("Coral CLI unavailable");
          } else {
            const tables = {Sentry:"sentry.issues",GitHub:"github.repos",PagerDuty:"pagerduty.incidents",Datadog:"datadog.metrics",Slack:"slack.channels"};
            await this.executeQuery("select 1 from " + tables[source] + " limit 1", 2500);
          }
          return { source, healthy: true, latencyMs: Math.round(performance.now() - started) };
        } catch (error) {
          return { source, healthy: false, latencyMs: Math.round(performance.now() - started), message: error instanceof Error ? error.message : "Unknown error" };
        }
      })
    );
  }

  private async executeLocalSql(query: string, timeoutMs: number): Promise<Omit<SqlResult, "durationMs" | "cached">> {
    const timeout = new Promise<never>((_, reject) => setTimeout(() => reject(new Error("SQL query timed out")), timeoutMs).unref());
    const execution = sqlite.execute(query);
    const result = await Promise.race([execution, timeout]);
    const rows = result.rows.map((row) => Object.fromEntries(Object.entries(row)));
    return { columns: result.columns, rows };
  }

  private async executeRemoteCoral(query: string, timeoutMs: number): Promise<Omit<SqlResult, "durationMs" | "cached">> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(env.CORAL_SQL_ENDPOINT!, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          ...(env.CORAL_API_KEY ? { authorization: `Bearer ${env.CORAL_API_KEY}` } : {})
        },
        body: JSON.stringify({ query }),
        signal: controller.signal
      });
      if (!response.ok) throw new Error(`Coral query failed: ${response.status}`);
      return (await response.json()) as Omit<SqlResult, "durationMs" | "cached">;
    } finally {
      clearTimeout(timeout);
    }
  }

  private async executeCoralCli(query: string, timeoutMs: number): Promise<Omit<SqlResult, "durationMs" | "cached">> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);
    try {
      // Pass the query to coral sql using execFileAsync
      const { stdout } = await execFileAsync(
        CORAL_PATH,
        ["sql", "--format", "json", query],
        { signal: controller.signal }
      );
      const rawRows = JSON.parse(stdout);
      const rows = Array.isArray(rawRows) ? rawRows : [];
      // Infer columns from the first row's keys, if available
      const columns = rows.length > 0 ? Object.keys(rows[0]) : [];
      return { columns, rows };
    } catch (error) {
      if ((error as any).name === "AbortError") {
         throw new Error("SQL query timed out (CLI)");
      }
      throw new Error(`Coral CLI failed: ${(error as any).stderr || (error as Error).message}`);
    } finally {
      clearTimeout(timeout);
    }
  }
}

export const coralService = new CoralService();
