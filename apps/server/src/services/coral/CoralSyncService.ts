import { sqlite } from "../../db/client.js";
import { coralService } from "./CoralService.js";
import crypto from "crypto";

class CoralSyncService {
  private interval: ReturnType<typeof setInterval> | null = null;
  private isSyncing = false;

  /**
   * Start the background Coral table synchronizer. Runs every 30 seconds by default.
   */
  start(intervalMs = 30_000) {
    if (this.interval) return;
    console.log("[CoralSync] 🔄 Background Coral Synchronizer started");
    
    // Execute a sync on start
    this.sync();
    
    // Schedule periodic polling
    this.interval = setInterval(() => this.sync(), intervalMs);
  }

  stop() {
    if (this.interval) {
      clearInterval(this.interval);
      this.interval = null;
      console.log("[CoralSync] ⏹ Background Coral Synchronizer stopped");
    }
  }

  /**
   * Main synchronization job: Queries virtual tables from Coral CLI and ingests into local SQLite
   */
  async sync() {
    if (this.isSyncing) return;
    this.isSyncing = true;

    try {
      console.log("[CoralSync] 🔄 Querying virtual tables from Coral MCP...");

      // ─── 1. Sync Sentry Issues ─────────────────────────────────────────────
      try {
        const sentryRes = await coralService.executeQuery(
          "select id, title, project, level, culprit, first_seen, last_seen from sentry.issues order by last_seen desc limit 5",
          4000,
          true // bypass cache to get freshest virtual data
        );

        for (const row of sentryRes.rows) {
          if (!row.id) continue;
          
          const id = `sentry-${row.id}`;
          const title = String(row.title ?? row.culprit ?? "Sentry Alert");
          const service = String(row.project ?? "unknown-service");
          const severity = String(row.level === "error" || row.level === "fatal" ? "critical" : "high");
          const firstSeen = String(row.first_seen ?? new Date().toISOString());
          const lastSeen = String(row.last_seen ?? new Date().toISOString());
          const fingerprint = `sentry:${service}:${row.id}`;

          // Check if it already exists
          const existing = await sqlite.execute({
            sql: "SELECT id FROM incidents WHERE id = ? LIMIT 1",
            args: [id]
          });

          if (existing.rows.length === 0) {
            await sqlite.execute({
              sql: `INSERT INTO incidents (id, title, service, severity, status, first_seen, last_seen, occurrences, owner, fingerprint)
                    VALUES (?, ?, ?, ?, 'open', ?, ?, 1, 'sentry-mcp', ?)`,
              args: [id, title, service, severity, firstSeen, lastSeen, fingerprint]
            });
            console.log(`[CoralSync] ➕ Ingested live incident from Coral Sentry: ${title}`);

            // Insert matching alert record
            const alertId = `alert-${crypto.randomUUID().slice(0, 8)}`;
            await sqlite.execute({
              sql: `INSERT INTO alerts (id, incident_id, source, title, severity, timestamp, status)
                    VALUES (?, ?, 'Sentry', ?, ?, ?, 'triggered')`,
              args: [alertId, id, title, severity, lastSeen]
            });
          } else {
            // Update timestamps and keep active
            await sqlite.execute({
              sql: "UPDATE incidents SET last_seen = ? WHERE id = ?",
              args: [lastSeen, id]
            });
          }
        }
      } catch (e) {
        // Gracefully ignore if sentry connector is not configured in Coral
      }

      // ─── 2. Sync PagerDuty Incidents ────────────────────────────────────────
      try {
        const pdRes = await coralService.executeQuery(
          "select id, title, service_name, status, urgency, created_at from pagerduty.incidents order by created_at desc limit 5",
          4000,
          true
        );

        for (const row of pdRes.rows) {
          if (!row.id) continue;

          const id = `pd-${row.id}`;
          const title = String(row.title ?? "PagerDuty Outage Alert");
          const service = String(row.service_name ?? "unknown-service");
          const severity = String(row.urgency === "high" ? "critical" : "high");
          const createdAt = String(row.created_at ?? new Date().toISOString());
          const fingerprint = `pd:${service}:${row.id}`;

          const existing = await sqlite.execute({
            sql: "SELECT id FROM incidents WHERE id = ? LIMIT 1",
            args: [id]
          });

          if (existing.rows.length === 0) {
            await sqlite.execute({
              sql: `INSERT INTO incidents (id, title, service, severity, status, first_seen, last_seen, occurrences, owner, fingerprint)
                    VALUES (?, ?, ?, ?, 'open', ?, ?, 1, 'pagerduty-mcp', ?)`,
              args: [id, title, service, severity, createdAt, createdAt, fingerprint]
            });
            console.log(`[CoralSync] ➕ Ingested live incident from Coral PagerDuty: ${title}`);

            const alertId = `alert-${crypto.randomUUID().slice(0, 8)}`;
            await sqlite.execute({
              sql: `INSERT INTO alerts (id, incident_id, source, title, severity, timestamp, status)
                    VALUES (?, ?, 'PagerDuty', ?, ?, ?, 'triggered')`,
              args: [alertId, id, title, severity, createdAt]
            });
          }
        }
      } catch (e) {
        // Gracefully ignore if PagerDuty connector is not configured in Coral
      }

      // ─── 3. Sync GitHub Commits ────────────────────────────────────────────
      try {
        let commitRes;
        try {
          commitRes = await coralService.executeQuery(
            "select * from github.commits limit 10",
            4000,
            true
          );
        } catch {
          commitRes = await coralService.executeQuery(
            "select sha, message, author_name, repo_name, commit_time, html_url from github.commits order by commit_time desc limit 10",
            4000,
            true
          );
        }

        const findValue = (row: Record<string, any>, candidates: string[]): any => {
          for (const candidate of candidates) {
            if (candidate in row && row[candidate] !== undefined && row[candidate] !== null) {
              return row[candidate];
            }
          }
          return undefined;
        };

        for (const row of commitRes.rows) {
          const shaVal = findValue(row, ["sha", "hash", "commit_sha", "id"]);
          if (!shaVal) continue;

          const sha = String(shaVal);
          const message = String(findValue(row, ["message", "commit_message", "title", "summary"]) ?? "no message");
          const author = String(findValue(row, ["author_name", "author", "author_username", "committer"]) ?? "unknown");
          const repo = String(findValue(row, ["repo_name", "repo", "repository", "name"]) ?? "unknown-repo");
          const commitTime = String(findValue(row, ["commit_time", "date", "timestamp", "created_at"]) ?? new Date().toISOString());
          const url = String(findValue(row, ["html_url", "url", "commit_url"]) ?? "");

          // Find an active open incident to relate this commit to
          const openIncidents = await sqlite.execute("SELECT id FROM incidents WHERE status = 'open' ORDER BY last_seen DESC LIMIT 1");
          const incidentId = openIncidents.rows[0]?.id ? String(openIncidents.rows[0].id) : "inc_checkout_502";

          const existing = await sqlite.execute({
            sql: "SELECT sha FROM commits WHERE sha = ? LIMIT 1",
            args: [sha]
          });

          if (existing.rows.length === 0) {
            // Assess risk of commit based on typical bug/change keywords
            const lowerMsg = message.toLowerCase();
            let riskScore = 0.35;
            if (lowerMsg.includes("timeout") || lowerMsg.includes("fix") || lowerMsg.includes("retry") || lowerMsg.includes("refactor") || lowerMsg.includes("break")) {
              riskScore = 0.88;
            }

            await sqlite.execute({
              sql: `INSERT INTO commits (sha, incident_id, message, author, repo, deployed_at, risk_score, url)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
              args: [sha, incidentId, message, author, repo, commitTime, riskScore, url]
            });
            console.log(`[CoralSync] 🐙 Ingested live commit from Coral Git: ${sha.slice(0, 7)}`);
          }
        }
      } catch (e) {
        // Gracefully ignore if GitHub connector is not configured in Coral
      }

    } catch (err) {
      console.error("[CoralSync] Synchronization loop crashed:", err);
    } finally {
      this.isSyncing = false;
    }
  }
}

export const coralSyncService = new CoralSyncService();
