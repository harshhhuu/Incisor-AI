import type { CorrelationData, Incident, SourceHealth, SqlResult } from "@incisor/types";
import { assertSafeSql } from "@incisor/shared";
import { sqlite } from "../../db/client.js";
import { env } from "../../config/env.js";
import { cache } from "../cache/MemoryCache.js";

const sourceNames: SourceHealth["source"][] = ["Sentry", "GitHub", "PagerDuty", "Datadog", "Slack", "Coral"];

export class CoralService {
  async executeQuery(query: string, timeoutMs = 4500): Promise<SqlResult> {
    const safeQuery = assertSafeSql(query);
    const key = `sql:${safeQuery}`;
    const started = performance.now();
    const result = await cache.dedupe(key, 30_000, async () => {
      if (env.CORAL_SQL_ENDPOINT) {
        return this.executeRemoteCoral(safeQuery, timeoutMs);
      }
      return this.executeLocalSql(safeQuery, timeoutMs);
    });

    return {
      ...result.value,
      durationMs: Math.round(performance.now() - started),
      cached: result.cached
    };
  }

  async listIncidents(): Promise<Incident[]> {
    const result = await this.executeQuery(
      "select id, title, service, severity, status, first_seen as firstSeen, last_seen as lastSeen, occurrences, owner, fingerprint from incidents order by last_seen desc"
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

  async discoverSchema() {
    const tables = await this.executeQuery("select name from sqlite_master where type = 'table' order by name");
    const schema = await Promise.all(
      tables.rows.map(async (row) => {
        const name = String(row.name);
        const columns = await this.executeQuery(`select name, type from pragma_table_info('${name}')`);
        return { name, columns: columns.rows };
      })
    );
    return schema;
  }

  async checkSourceHealth(): Promise<SourceHealth[]> {
    return Promise.all(
      sourceNames.map(async (source) => {
        const started = performance.now();
        try {
          if (source === "Coral") await this.executeQuery("select 1 as ok", 1000);
          return { source, healthy: true, latencyMs: Math.round(performance.now() - started) };
        } catch (error) {
          return { source, healthy: false, latencyMs: Math.round(performance.now() - started), message: error instanceof Error ? error.message : "Unknown error" };
        }
      })
    );
  }

  private async executeLocalSql(query: string, timeoutMs: number): Promise<Omit<SqlResult, "durationMs" | "cached">> {
    const timeout = new Promise<never>((_, reject) => setTimeout(() => reject(new Error("SQL query timed out")), timeoutMs));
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
}

export const coralService = new CoralService();
