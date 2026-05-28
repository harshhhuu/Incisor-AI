import type { CorrelationData } from "@incisor/types";
import { env } from "../../config/env.js";

export class NlpEngine {
  /**
   * Generates a dynamic Root Cause Analysis (RCA) report.
   * Uses the local offline generator.
   */
  async *generateRca(correlationData: CorrelationData): AsyncGenerator<string> {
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

      // Namespace boost: e.g. "github.commits" gets boosted if prompt has "github"
      const namespace = tableName.split(".")[0];
      if (namespace && namespace !== tableName && promptLower.includes(namespace)) {
        score += 20;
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

    // Remap github.repos to github.repositories so we can search ANY github account's repos using owner__login
    if (targetTable === "github.repos" || targetTable === "github.user_repos") {
      targetTable = "github.repositories";
    }

    const matchedTableSchema = schema.find((t) => t.name === targetTable);
    const columns = matchedTableSchema ? matchedTableSchema.columns.map((c) => c.name) : [];

    // 2. Select columns extraction (e.g. "show id and title")
    let selectFields = "*";
    if (columns.length > 0) {
      // Split prompt to only look for select columns in the prefix (before filters like 'from', 'where', 'user', 'repo')
      const selectContext = promptLower.split(/\b(?:from|where|user|repo|with|for)\b/)[0] ?? promptLower;

      const foundCols = columns.filter((col) => {
        const colLower = col.toLowerCase();
        if (colLower.length <= 2) return false;
        
        // Match if mentioned as an isolated word in the select context
        const regex = new RegExp(`\\b${colLower}\\b`);
        return regex.test(selectContext);
      });

      if (foundCols.length > 0) {
        selectFields = foundCols.join(", ");
      } else if (targetTable === "github.repositories") {
        // Fallback to essential columns instead of all 128 raw API fields
        selectFields = "id, name, full_name, description, private, stargazers_count, language, updated_at";
      } else if (targetTable === "github.commits") {
        // Fallback to clean commit details
        selectFields = "sha, commit__message, author__login, commit__author__date";
      }
    }

    // 3. Dynamic Filter & Condition extraction (WHERE clause)
    const whereConditions: string[] = [];

    if (matchedTableSchema) {
      for (const col of matchedTableSchema.columns) {
        const colLower = col.name.toLowerCase();

        // Skip dynamic heuristic columns for now to avoid double-adding
        if (colLower === "owner" || colLower === "repo" || colLower === "owner__login") continue;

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
    if (targetTable?.startsWith("github.")) {
      // Extract owner (e.g. from user - "harshhhuu" or owner = "harshhhuu" or user: "harshhhuu")
      const ownerMatch = promptLower.match(/(?:owner|user)\s*(?:-|is|=|:)\s*['"]?([a-zA-Z0-9_-]+)['"]?/);
      let owner = ownerMatch?.[1];
      
      const ownerColumnName = targetTable === "github.repositories" ? "owner__login" : "owner";

      if (owner) {
        whereConditions.push(`${ownerColumnName} = '${owner}'`);
      } else if (!whereConditions.some((c) => c.toLowerCase().includes(ownerColumnName))) {
        owner = 'harshhhuu';
        whereConditions.push(`${ownerColumnName} = '${owner}'`);
      }

      if (targetTable === "github.commits") {
        // Extract repo (e.g. from repo - "Incisor-AI" or repo = "Incisor-AI" or repo: "Incisor-AI")
        const repoMatch = promptLower.match(/repo\s*(?:-|is|=|:)\s*['"]?([a-zA-Z0-9_-]+)['"]?/);
        let repo = repoMatch?.[1];
        if (repo) {
          whereConditions.push(`repo = '${repo}'`);
        } else if (!whereConditions.some((c) => c.toLowerCase().includes("repo"))) {
          // If a custom owner was provided but no repository was specified, raise a helpful error
          if (owner !== 'harshhhuu') {
            throw new Error(`To fetch commits for user "${owner}", you must specify the repository name (e.g., add \`and repo - "my-repo"\` to your query).`);
          }
          repo = 'Incisor-AI';
          whereConditions.push(`repo = '${repo}'`);
        }
      }
    }

    // 4.5 Heuristics for common SRE phrases
    if (columns.includes("severity")) {
      if (promptLower.includes("critical")) whereConditions.push("severity = 'critical'");
      else if (promptLower.includes("high")) whereConditions.push("severity = 'high'");
      else if (promptLower.includes("medium")) whereConditions.push("severity = 'medium'");
      else if (promptLower.includes("low")) whereConditions.push("severity = 'low'");
    }

    // 5. Order clause compilation
    let orderClause = "";
    if (promptLower.includes("latest") || promptLower.includes("recent") || promptLower.includes("newest") || promptLower.includes("past hour") || promptLower.includes("last hour")) {
      if (columns.includes("last_seen")) {
        orderClause = " ORDER BY last_seen DESC";
      } else if (columns.includes("timestamp")) {
        orderClause = " ORDER BY timestamp DESC";
      } else if (columns.includes("deployed_at")) {
        orderClause = " ORDER BY deployed_at DESC";
      } else if (columns.includes("commit__author__date")) {
        orderClause = " ORDER BY commit__author__date DESC";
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

  async generateGeneralResponse(message: string): Promise<string> {
    return `I am IncisorAI, your autonomous SRE agent. I can help you run queries and actions across your incident mesh like:
• *"Show me critical incidents"*
• *"Run root cause analysis on the latest incident"*
• *"Scan for anomalies"*
• *"Declare a war room"*`;
  }
}

export const nlpEngine = new NlpEngine();
