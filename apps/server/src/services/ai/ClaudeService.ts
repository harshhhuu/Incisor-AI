import Anthropic from "@anthropic-ai/sdk";
import type { CorrelationData } from "@incisor/types";
import { env } from "../../config/env.js";

export class ClaudeService {
  private client = env.ANTHROPIC_API_KEY ? new Anthropic({ apiKey: env.ANTHROPIC_API_KEY }) : null;

  async *generateRca(correlationData: CorrelationData): AsyncGenerator<string> {
    const prompt = this.buildPrompt(correlationData);

    if (!this.client) {
      yield this.localRca(correlationData);
      return;
    }

    const stream = await this.client.messages.create({
      model: "claude-3-5-sonnet-latest",
      max_tokens: 1800,
      temperature: 0.2,
      stream: true,
      system: "You are an expert incident commander. Produce concise, evidence-backed RCA reports in markdown with confidence levels and clear remediation.",
      messages: [{ role: "user", content: prompt }]
    });

    for await (const event of stream) {
      if (event.type === "content_block_delta" && event.delta.type === "text_delta") {
        yield event.delta.text;
      }
    }
  }

  private buildPrompt(data: CorrelationData) {
    return `Generate a production incident RCA using this correlated incident intelligence.

Required sections:
- Executive summary
- Timeline
- Likely root cause
- Impacted systems
- Suspected commits
- Remediation suggestions
- Follow-up actions
- Confidence levels

Use markdown, collapsible <details> sections where helpful, and cite evidence from alerts, Slack, commits, and metrics.

Correlation JSON:
${JSON.stringify(data, null, 2)}`;
  }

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
