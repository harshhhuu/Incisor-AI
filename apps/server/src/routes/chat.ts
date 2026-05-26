import { Router } from "express";
import { chatNlpService } from "../services/ai/ChatNlpService.js";
import { anomalyWatcher } from "../services/ai/AnomalyWatcherService.js";
import { sqlite } from "../db/client.js";
import crypto from "crypto";

export const chatRouter = Router();
export const actionsRouter = Router();
export const eventsRouter = Router();

// ─── POST /api/chat ──────────────────────────────────────────────────────────
chatRouter.post("/", async (req, res, next) => {
  try {
    const { message } = req.body;
    if (!message || typeof message !== "string" || message.trim().length === 0) {
      res.status(400).json({ error: "Message is required" });
      return;
    }
    const response = await chatNlpService.process(message.trim());
    res.json(response);
  } catch (error) {
    next(error);
  }
});

// ─── POST /api/actions/declare-incident ──────────────────────────────────────
actionsRouter.post("/declare-incident", async (req, res, next) => {
  try {
    const { incidentId, title, severity, rcaSummary } = req.body;

    if (!incidentId || !title) {
      res.status(400).json({ error: "incidentId and title are required" });
      return;
    }

    const slug = title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 40);
    const channelName = `#inc-${slug}`;
    const timestamp = new Date().toISOString();

    // ─── Simulated Slack + PagerDuty Integration ──────────────────────
    console.log(`\n${"═".repeat(60)}`);
    console.log(`🚨 INCIDENT DECLARED — WAR ROOM ACTIVATED`);
    console.log(`${"─".repeat(60)}`);
    console.log(`  📢 Slack Channel:  ${channelName} (created)`);
    console.log(`  📟 PagerDuty:      On-call paged for ${severity} severity`);
    console.log(`  📋 Incident:       ${title}`);
    console.log(`  🆔 ID:             ${incidentId}`);
    console.log(`  ⏰ Time:           ${timestamp}`);
    if (rcaSummary) {
      console.log(`  🧠 RCA Posted:     ${rcaSummary.slice(0, 100)}...`);
    }
    console.log(`${"═".repeat(60)}\n`);

    res.json({
      success: true,
      channelName,
      timestamp,
      message: `War room ${channelName} created. On-call engineer paged via PagerDuty. RCA summary posted to channel.`,
      actions: [
        { type: "slack-channel-created", channel: channelName },
        { type: "pagerduty-paged", severity: severity ?? "high", owner: "on-call-engineer" },
        { type: "rca-posted", channel: channelName }
      ]
    });
  } catch (error) {
    next(error);
  }
});

// ─── POST /api/actions/pin-widget ────────────────────────────────────────────
actionsRouter.post("/pin-widget", async (req, res, next) => {
  try {
    const { title, query, chartType } = req.body;

    if (!title || !query) {
      res.status(400).json({ error: "title and query are required" });
      return;
    }

    const id = `widget_${crypto.randomUUID().slice(0, 8)}`;
    const createdAt = new Date().toISOString();

    await sqlite.execute({
      sql: "INSERT INTO pinned_widgets (id, title, query, chart_type, created_at) VALUES (?, ?, ?, ?, ?)",
      args: [id, title, query, chartType ?? "bar", createdAt]
    });

    console.log(`📌 Widget pinned: "${title}" → ${query.slice(0, 60)}...`);

    res.json({
      success: true,
      widget: { id, title, query, chartType: chartType ?? "bar", createdAt }
    });
  } catch (error) {
    next(error);
  }
});

// ─── DELETE /api/actions/unpin-widget ─────────────────────────────────────────
actionsRouter.delete("/unpin-widget/:id", async (req, res, next) => {
  try {
    const { id } = req.params;
    await sqlite.execute({ sql: "DELETE FROM pinned_widgets WHERE id = ?", args: [id] });
    console.log(`📌 Widget unpinned: ${id}`);
    res.json({ success: true });
  } catch (error) {
    next(error);
  }
});

// ─── GET /api/actions/widgets ────────────────────────────────────────────────
actionsRouter.get("/widgets", async (_req, res, next) => {
  try {
    const result = await sqlite.execute("SELECT id, title, query, chart_type as chartType, created_at as createdAt FROM pinned_widgets ORDER BY created_at DESC");
    res.json(result.rows);
  } catch (error) {
    next(error);
  }
});

// ─── GET /api/events/anomalies (SSE) ────────────────────────────────────────
eventsRouter.get("/anomalies", (req, res) => {
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  res.flushHeaders();

  // Send initial keepalive
  res.write(`event: connected\ndata: ${JSON.stringify({ status: "watching" })}\n\n`);

  // Register this client with the anomaly watcher
  anomalyWatcher.addClient(res);
});

// ─── POST /api/actions/revert-commit ─────────────────────────────────────────
actionsRouter.post("/revert-commit", async (req, res, next) => {
  try {
    const { sha, repo, incidentId, author } = req.body;

    if (!sha || !repo) {
      res.status(400).json({ error: "sha and repo are required" });
      return;
    }

    const timestamp = new Date().toISOString();
    const revertBranch = `revert-${sha.slice(0, 7)}`;
    const prNumber = Math.floor(Math.random() * 9000) + 1000;

    // ─── Simulated GitHub Revert + Incident Mitigation ──────────────
    console.log(`\n${"═".repeat(60)}`);
    console.log(`⏪ AUTO-REVERT EXECUTED — PROACTIVE REMEDIATION`);
    console.log(`${"─".repeat(60)}`);
    console.log(`  🔀 GitHub:         Revert PR #${prNumber} created on ${revertBranch}`);
    console.log(`  📦 Repository:     ${repo}`);
    console.log(`  🔗 Commit:         ${sha}`);
    console.log(`  👤 Original Author: ${author ?? "unknown"}`);
    console.log(`  🆔 Incident:       ${incidentId ?? "N/A"}`);
    console.log(`  ⏰ Reverted At:    ${timestamp}`);
    console.log(`  📊 Status:         Incident auto-mitigated`);
    console.log(`${"═".repeat(60)}\n`);

    // Update the incident status to "mitigated" if we have an incident ID
    if (incidentId) {
      try {
        await sqlite.execute({
          sql: "UPDATE incidents SET status = 'mitigated' WHERE id = ?",
          args: [incidentId]
        });
        console.log(`[RevertAction] ✅ Incident ${incidentId} status → mitigated`);
      } catch {
        console.log(`[RevertAction] ⚠️ Could not update incident status`);
      }
    }

    res.json({
      success: true,
      revert: {
        prNumber,
        branch: revertBranch,
        sha,
        repo,
        timestamp,
        url: `https://github.com/${repo}/pull/${prNumber}`
      },
      message: `Revert PR #${prNumber} created on branch \`${revertBranch}\`. Commit \`${sha.slice(0, 7)}\` has been reverted. Incident status updated to mitigated.`,
      actions: [
        { type: "github-pr-created", pr: prNumber, branch: revertBranch },
        { type: "incident-mitigated", incidentId: incidentId ?? null }
      ]
    });
  } catch (error) {
    next(error);
  }
});
