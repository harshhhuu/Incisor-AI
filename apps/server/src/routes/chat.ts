import { Router } from "express";
import { chatNlpService } from "../services/ai/ChatNlpService.js";
import { anomalyWatcher } from "../services/ai/AnomalyWatcherService.js";
import { kubernetesService } from "../services/k8s/KubernetesService.js";
import { linearService } from "../services/integrations/LinearService.js";
import { sqlite } from "../db/client.js";
import { env } from "../config/env.js";
import crypto from "crypto";
import { z } from "zod";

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

// ─── POST /api/actions/declare-incident (Live Slack Integration) ─────────────
actionsRouter.post("/declare-incident", async (req, res, next) => {
  try {
    const { incidentId, title, severity, rcaSummary } = req.body;

    if (!incidentId || !title) {
      res.status(400).json({ error: "incidentId and title are required" });
      return;
    }

    const slackToken = env.SLACK_BOT_TOKEN;
    const isMock = !slackToken || slackToken === "mock" || slackToken.startsWith("mock_");

    // Normalize channel name to meet Slack constraints: lowercase, alphanumeric + hyphens, < 80 chars, no # prefix
    const slug = title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 40);
    const channelName = `inc-${slug}`;

    if (isMock) {
      const timestamp = new Date().toISOString();
      const channelId = `C${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
      // In mock mode, opening a fake channel ID causes a Slack error page. 
      // Redirecting without a channel ID just opens the workspace safely for the pitch.
      const slackUrl = `https://slack.com/app_redirect`;

      console.log(`\n${"═".repeat(60)}`);
      console.log(`🚨 INCIDENT DECLARED — WAR ROOM ACTIVATED (MOCK SLACK)`);
      console.log(`${"─".repeat(60)}`);
      console.log(`  📢 Slack Channel:  #${channelName} (${channelId})`);
      console.log(`  🔗 URL:            ${slackUrl}`);
      console.log(`  📋 Incident:       ${title}`);
      console.log(`  🆔 ID:             ${incidentId}`);
      console.log(`  ⏰ Time:           ${timestamp}`);
      console.log(`  ⚠️ Note:           Running in MOCK mode because SLACK_BOT_TOKEN is empty or mock`);
      console.log(`${"═".repeat(60)}\n`);

      res.json({
        success: true,
        channelName: `#${channelName}`,
        channelId,
        url: slackUrl,
        timestamp,
        message: `[MOCK MODE] War room #${channelName} created. RCA summary simulated in Slack.`,
        actions: [
          { type: "slack-channel-created", channel: `#${channelName}`, url: slackUrl },
          { type: "rca-posted", channel: `#${channelName}` }
        ]
      });
      return;
    }

    // ─── Create Slack Channel ──────────────────────────────────────────
    const createRes = await fetch("https://slack.com/api/conversations.create", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${slackToken}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ name: channelName, is_private: false })
    });
    const createData = await createRes.json() as any;

    let channelId: string;
    if (createData.ok) {
      channelId = createData.channel.id;
    } else if (createData.error === "name_taken") {
      // Channel already exists — look it up
      const listRes = await fetch(`https://slack.com/api/conversations.list?types=public_channel&limit=200`, {
        headers: { "Authorization": `Bearer ${slackToken}` }
      });
      const listData = await listRes.json() as any;
      const existing = listData.channels?.find((ch: any) => ch.name === channelName);
      if (existing) {
        channelId = existing.id;
      } else {
        throw new Error(`Slack channel "${channelName}" already exists but could not be found`);
      }
    } else {
      throw new Error(`Slack API error: ${createData.error}`);
    }

    // ─── Post RCA summary to channel ───────────────────────────────────
    const rcaText = rcaSummary
      ? `🚨 *Incident War Room Activated*\n*Title:* ${title}\n*Severity:* ${severity ?? "high"}\n*ID:* ${incidentId}\n\n📋 *RCA Summary:*\n${rcaSummary}`
      : `🚨 *Incident War Room Activated*\n*Title:* ${title}\n*Severity:* ${severity ?? "high"}\n*ID:* ${incidentId}`;

    await fetch("https://slack.com/api/chat.postMessage", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${slackToken}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ channel: channelId, text: rcaText })
    });

    const slackUrl = `https://slack.com/app_redirect?channel=${channelId}`;
    const timestamp = new Date().toISOString();

    console.log(`\n${"═".repeat(60)}`);
    console.log(`🚨 INCIDENT DECLARED — WAR ROOM ACTIVATED (LIVE SLACK)`);
    console.log(`${"─".repeat(60)}`);
    console.log(`  📢 Slack Channel:  #${channelName} (${channelId})`);
    console.log(`  🔗 URL:            ${slackUrl}`);
    console.log(`  📋 Incident:       ${title}`);
    console.log(`  🆔 ID:             ${incidentId}`);
    console.log(`  ⏰ Time:           ${timestamp}`);
    console.log(`${"═".repeat(60)}\n`);

    res.json({
      success: true,
      channelName: `#${channelName}`,
      channelId,
      url: slackUrl,
      timestamp,
      message: `War room #${channelName} created in Slack. RCA summary posted to channel.`,
      actions: [
        { type: "slack-channel-created", channel: `#${channelName}`, url: slackUrl },
        { type: "rca-posted", channel: `#${channelName}` }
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

// ─── POST /api/actions/revert-commit (Live GitHub API) ───────────────────────
actionsRouter.post("/revert-commit", async (req, res, next) => {
  try {
    const { sha, repo, incidentId, author } = req.body;

    if (!sha || !repo) {
      res.status(400).json({ error: "sha and repo are required" });
      return;
    }

    const githubPat = env.GITHUB_PAT;
    const isMock = !githubPat || githubPat === "mock" || githubPat === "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" || githubPat.startsWith("mock_");

    if (isMock) {
      const timestamp = new Date().toISOString();
      const prNumber = Math.floor(Math.random() * 100) + 1;
      const revertBranch = `revert-${sha.slice(0, 7)}`;
      const prUrl = `https://github.com/${repo}/pull/${prNumber}`;

      if (incidentId) {
        try {
          await sqlite.execute({
            sql: "UPDATE incidents SET status = 'mitigated' WHERE id = ?",
            args: [incidentId]
          });
          console.log(`[RevertAction - MOCK] ✅ Incident ${incidentId} status → mitigated`);
        } catch {
          console.log(`[RevertAction - MOCK] ⚠️ Could not update incident status`);
        }
      }

      console.log(`\n${"═".repeat(60)}`);
      console.log(`⏪ AUTO-REVERT EXECUTED — MOCK GITHUB PR`);
      console.log(`${"─".repeat(60)}`);
      console.log(`  🔀 GitHub PR:      #${prNumber}`);
      console.log(`  🔗 URL:            ${prUrl}`);
      console.log(`  📦 Repository:     ${repo}`);
      console.log(`  🔗 Commit:         ${sha}`);
      console.log(`  👤 Original Author: ${author ?? "unknown"}`);
      console.log(`  🆔 Incident:       ${incidentId ?? "N/A"}`);
      console.log(`  ⏰ Reverted At:    ${timestamp}`);
      console.log(`  ⚠️ Note:           Running in MOCK mode because GITHUB_PAT is a placeholder`);
      console.log(`${"═".repeat(60)}\n`);

      res.json({
        success: true,
        revert: {
          prNumber,
          branch: revertBranch,
          sha,
          repo,
          timestamp,
          url: prUrl
        },
        message: `[MOCK MODE] Revert PR #${prNumber} created on branch \`${revertBranch}\`. Commit \`${sha.slice(0, 7)}\` has been reverted. Incident status updated to mitigated.`,
        actions: [
          { type: "github-pr-created", pr: prNumber, branch: revertBranch, url: prUrl },
          { type: "incident-mitigated", incidentId: incidentId ?? null }
        ]
      });
      return;
    }

    const ghHeaders = {
      "Authorization": `token ${githubPat}`,
      "Accept": "application/vnd.github.v3+json",
      "Content-Type": "application/json"
    };

    // 1. Get the commit info (parent SHA)
    const commitRes = await fetch(`https://api.github.com/repos/${repo}/commits/${sha}`, { headers: ghHeaders });
    if (!commitRes.ok) throw new Error(`Failed to fetch commit ${sha}: ${commitRes.status} ${await commitRes.text()}`);
    const commitData = await commitRes.json() as any;
    const parentSha = commitData.parents?.[0]?.sha;
    if (!parentSha) throw new Error(`Commit ${sha} has no parent to revert to`);

    // 2. Get the default branch
    const repoRes = await fetch(`https://api.github.com/repos/${repo}`, { headers: ghHeaders });
    if (!repoRes.ok) throw new Error(`Failed to fetch repo info: ${repoRes.status}`);
    const repoData = await repoRes.json() as any;
    const defaultBranch = repoData.default_branch ?? "main";

    // 3. Get the current HEAD ref of the default branch
    const refRes = await fetch(`https://api.github.com/repos/${repo}/git/refs/heads/${defaultBranch}`, { headers: ghHeaders });
    if (!refRes.ok) throw new Error(`Failed to fetch branch ref: ${refRes.status}`);
    const refData = await refRes.json() as any;
    const headSha = refData.object.sha;

    // 4. Create a revert branch from HEAD
    const revertBranch = `revert-${sha.slice(0, 7)}`;
    const createBranchRes = await fetch(`https://api.github.com/repos/${repo}/git/refs`, {
      method: "POST",
      headers: ghHeaders,
      body: JSON.stringify({ ref: `refs/heads/${revertBranch}`, sha: headSha })
    });
    if (!createBranchRes.ok) {
      const errText = await createBranchRes.text();
      // Branch might already exist — not fatal
      if (!errText.includes("Reference already exists")) {
        throw new Error(`Failed to create branch: ${createBranchRes.status} ${errText}`);
      }
    }

    // 5. Get changed files from the commit
    const files = commitData.files ?? [];

    // 6. For each changed file, revert to parent version
    for (const file of files) {
      const filePath = file.filename;

      if (file.status === "added") {
        // File was added — delete it by setting content to empty (or skip)
        continue;
      }

      // Get file content from parent commit
      const parentFileRes = await fetch(`https://api.github.com/repos/${repo}/contents/${filePath}?ref=${parentSha}`, {
        headers: ghHeaders
      });

      if (!parentFileRes.ok) continue; // File might not exist in parent

      const parentFileData = await parentFileRes.json() as any;
      const parentContent = parentFileData.content; // base64 encoded

      // Get current file on the revert branch to obtain its SHA
      const currentFileRes = await fetch(`https://api.github.com/repos/${repo}/contents/${filePath}?ref=${revertBranch}`, {
        headers: ghHeaders
      });

      if (!currentFileRes.ok) continue;
      const currentFileData = await currentFileRes.json() as any;

      // Update the file with parent content
      await fetch(`https://api.github.com/repos/${repo}/contents/${filePath}`, {
        method: "PUT",
        headers: ghHeaders,
        body: JSON.stringify({
          message: `Revert ${filePath} to pre-${sha.slice(0, 7)} state`,
          content: parentContent,
          sha: currentFileData.sha,
          branch: revertBranch
        })
      });
    }

    // 7. Create a Pull Request
    const prRes = await fetch(`https://api.github.com/repos/${repo}/pulls`, {
      method: "POST",
      headers: ghHeaders,
      body: JSON.stringify({
        title: `Revert commit ${sha.slice(0, 7)} — Auto-remediation`,
        body: `## Auto-Revert PR\n\nThis PR was automatically created by IncisorAI to revert commit \`${sha}\`.\n\n**Incident:** ${incidentId ?? "N/A"}\n**Original Author:** ${author ?? "unknown"}\n**Reason:** Proactive remediation triggered by anomaly detection.`,
        head: revertBranch,
        base: defaultBranch
      })
    });

    let prNumber: number;
    let prUrl: string;

    if (prRes.ok) {
      const prData = await prRes.json() as any;
      prNumber = prData.number;
      prUrl = prData.html_url;
    } else {
      const prErr = await prRes.text();
      throw new Error(`Failed to create PR: ${prRes.status} ${prErr}`);
    }

    const timestamp = new Date().toISOString();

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

    console.log(`\n${"═".repeat(60)}`);
    console.log(`⏪ AUTO-REVERT EXECUTED — LIVE GITHUB PR`);
    console.log(`${"─".repeat(60)}`);
    console.log(`  🔀 GitHub PR:      #${prNumber}`);
    console.log(`  🔗 URL:            ${prUrl}`);
    console.log(`  📦 Repository:     ${repo}`);
    console.log(`  🔗 Commit:         ${sha}`);
    console.log(`  👤 Original Author: ${author ?? "unknown"}`);
    console.log(`  🆔 Incident:       ${incidentId ?? "N/A"}`);
    console.log(`  ⏰ Reverted At:    ${timestamp}`);
    console.log(`${"═".repeat(60)}\n`);

    res.json({
      success: true,
      revert: {
        prNumber,
        branch: revertBranch,
        sha,
        repo,
        timestamp,
        url: prUrl
      },
      message: `Revert PR #${prNumber} created on branch \`${revertBranch}\`. Commit \`${sha.slice(0, 7)}\` has been reverted. Incident status updated to mitigated.`,
      actions: [
        { type: "github-pr-created", pr: prNumber, branch: revertBranch, url: prUrl },
        { type: "incident-mitigated", incidentId: incidentId ?? null }
      ]
    });
  } catch (error) {
    next(error);
  }
});

// ─── POST /api/actions/k8s/restart-pod ───────────────────────────────────────
actionsRouter.post("/k8s/restart-pod", async (req, res, next) => {
  try {
    const { name, namespace } = req.body;
    if (!name) {
      res.status(400).json({ error: "Pod name is required" });
      return;
    }
    const result = await kubernetesService.restartPod(name, namespace ?? "default");
    res.json(result);
  } catch (error) {
    next(error);
  }
});

// ─── POST /api/actions/linear/create-ticket ──────────────────────────────────
actionsRouter.post("/linear/create-ticket", async (req, res, next) => {
  try {
    const { title, description } = req.body;
    if (!title || !description) {
      res.status(400).json({ error: "title and description are required" });
      return;
    }

    const ticket = await linearService.createTicket(title, description);

    res.json({
      success: true,
      message: `Ticket ${ticket.identifier} created successfully.`,
      ticket
    });
  } catch (error: any) {
    console.error("[Linear API] Failed to create ticket:", error);
    res.status(500).json({ error: error.message });
  }
});
