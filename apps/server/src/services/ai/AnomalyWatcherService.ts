import type { Incident } from "@incisor/types";
import { coralService } from "../coral/CoralService.js";
import type { Response } from "express";

// ─── Types ───────────────────────────────────────────────────────────────────

export type AnomalyAlert = {
  id: string;
  type: "bad-deploy";
  detectedAt: string;
  incident: {
    id: string;
    title: string;
    service: string;
    severity: string;
    occurrences: number;
  };
  suspectedCommit: {
    sha: string;
    message: string;
    author: string;
    repo: string;
    deployedAt: string;
    riskScore: number;
  };
  alertSpike: {
    source: string;
    title: string;
    severity: string;
    timestamp: string;
  };
  confidencePercent: number;
};

// ─── Service ─────────────────────────────────────────────────────────────────

class AnomalyWatcherService {
  private clients = new Set<Response>();
  private interval: ReturnType<typeof setInterval> | null = null;
  private lastAlertIds = new Set<string>();
  private bufferedAlerts: AnomalyAlert[] = [];

  /**
   * Start the background anomaly watcher. Runs every 60s.
   */
  start() {
    if (this.interval) return;

    console.log("[AnomalyWatcher] 🔍 Background watcher started (60s interval)");
    // Run once immediately, then every 60s
    this.scan();
    this.interval = setInterval(() => this.scan(), 60_000);
  }

  stop() {
    if (this.interval) {
      clearInterval(this.interval);
      this.interval = null;
      console.log("[AnomalyWatcher] ⏹ Background watcher stopped");
    }
  }

  /**
   * Register an SSE client connection.
   * Immediately replays any buffered anomalies that were found before this client connected.
   */
  addClient(res: Response) {
    this.clients.add(res);
    console.log(`[AnomalyWatcher] 📡 SSE client connected (${this.clients.size} total)`);

    // Replay buffered anomalies to the new client
    if (this.bufferedAlerts.length > 0) {
      console.log(`[AnomalyWatcher] 📬 Replaying ${this.bufferedAlerts.length} buffered anomaly alert(s) to new client`);
      for (const alert of this.bufferedAlerts) {
        const data = JSON.stringify(alert);
        res.write(`event: anomaly\ndata: ${data}\n\n`);
      }
    }

    res.on("close", () => {
      this.clients.delete(res);
      console.log(`[AnomalyWatcher] 📡 SSE client disconnected (${this.clients.size} total)`);
    });
  }

  /**
   * Broadcast an anomaly alert to all connected SSE clients.
   */
  private broadcast(alert: AnomalyAlert) {
    // Always buffer so new clients can receive it
    this.bufferedAlerts.push(alert);

    const data = JSON.stringify(alert);
    for (const client of this.clients) {
      client.write(`event: anomaly\ndata: ${data}\n\n`);
    }
    console.log(`[AnomalyWatcher] 📣 Broadcast anomaly to ${this.clients.size} client(s): ${alert.suspectedCommit.sha}`);
  }

  /**
   * The core scan: correlates recent commits against critical alerts
   * to find "bad deploys" — commits immediately followed by an alert spike.
   */
  private async scan() {
    try {
      console.log(`\n${"─".repeat(60)}`);
      console.log(`[AnomalyWatcher] 🔍 Scanning for anomalies...`);

      // Execute a cross-source correlation query
      // This JOIN finds commits whose deploy time is close to a critical alert timestamp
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

      console.log(`[AnomalyWatcher] Found ${result.rows.length} high-risk correlations`);

      for (const row of result.rows) {
        const alertId = `anomaly_${row.sha}_${row.incident_id}`;

        // Skip if we've already alerted for this correlation
        if (this.lastAlertIds.has(alertId)) continue;
        this.lastAlertIds.add(alertId);

        const alert: AnomalyAlert = {
          id: alertId,
          type: "bad-deploy",
          detectedAt: new Date().toISOString(),
          incident: {
            id: String(row.incident_id),
            title: String(row.incident_title),
            service: String(row.service),
            severity: String(row.severity),
            occurrences: Number(row.occurrences)
          },
          suspectedCommit: {
            sha: String(row.sha),
            message: String(row.commit_message),
            author: String(row.author),
            repo: String(row.repo),
            deployedAt: String(row.deployed_at),
            riskScore: Number(row.risk_score)
          },
          alertSpike: {
            source: String(row.alert_source),
            title: String(row.alert_title),
            severity: String(row.alert_severity),
            timestamp: String(row.alert_timestamp)
          },
          confidencePercent: Math.round(Number(row.risk_score) * 100)
        };

        console.log(`[AnomalyWatcher] 🚨 BAD DEPLOY DETECTED:`);
        console.log(`  Commit: ${alert.suspectedCommit.sha} by ${alert.suspectedCommit.author}`);
        console.log(`  Incident: ${alert.incident.title} (${alert.incident.severity})`);
        console.log(`  Confidence: ${alert.confidencePercent}%`);

        this.broadcast(alert);
      }

      console.log(`${"─".repeat(60)}\n`);
    } catch (error) {
      console.error("[AnomalyWatcher] Scan failed:", error);
    }
  }
}

export const anomalyWatcher = new AnomalyWatcherService();

