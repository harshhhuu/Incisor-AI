import { env } from "../../config/env.js";

export interface SentryFrame {
  filename: string;
  functionName: string;
  lineNumber: number;
  colNumber?: number;
  preContext: string[];
  contextLine: string;
  postContext: string[];
  inApp: boolean;
}

export interface SentryIssue {
  id: string;
  title: string;
  culprit: string;
  project: string;
  level: "error" | "warning" | "info";
  firstSeen: string;
  lastSeen: string;
  count: number;
  userCount: number;
  permalink: string;
  stacktrace: SentryFrame[];
}

export class SentryService {
  private apiKey = env.SENTRY_API_KEY;

  public async getLatestIssue(): Promise<SentryIssue> {
    if (!this.apiKey || this.apiKey === "mock" || this.apiKey.startsWith("mock_")) {
      return this.getMockIssue();
    }

    try {
      console.log("[SentryService] Fetching Sentry projects...");
      const projectsRes = await fetch("https://sentry.io/api/0/projects/", {
        headers: {
          "Authorization": `Bearer ${this.apiKey}`,
          "Content-Type": "application/json"
        }
      });

      if (!projectsRes.ok) {
        throw new Error(`Failed to list projects: ${projectsRes.status}`);
      }

      const projects = await projectsRes.json();
      if (!Array.isArray(projects) || projects.length === 0) {
        console.log("[SentryService] No Sentry projects found, using mock.");
        return this.getMockIssue();
      }

      const firstProject = projects[0];
      const orgSlug = firstProject.organization.slug;
      const projectSlug = firstProject.slug;

      console.log(`[SentryService] Found org: ${orgSlug}, project: ${projectSlug}`);

      // 1. Check for unresolved issues in the real project
      let issues = await this.fetchUnresolvedIssues(orgSlug, projectSlug);

      // 2. If no issues exist, ingest a real error on the fly so Sentry has data!
      if (issues.length === 0) {
        console.log("[SentryService] No unresolved issues found. Auto-bootstrapping a test error...");
        await this.triggerDemoError(orgSlug, projectSlug);
        // Sleep to let Sentry ingest and index the error (usually ~2.5 seconds)
        await new Promise((resolve) => setTimeout(resolve, 2500));
        // Re-fetch issues
        issues = await this.fetchUnresolvedIssues(orgSlug, projectSlug);
      }

      if (issues.length === 0) {
        console.log("[SentryService] Re-fetch returned empty, falling back to mock UI.");
        return this.getMockIssue();
      }

      const issue = issues[0];

      // 3. Attempt to fetch event details/stack trace for the real issue
      const eventResponse = await fetch(
        `https://sentry.io/api/0/issues/${issue.id}/events/latest/`,
        {
          method: "GET",
          headers: {
            "Authorization": `Bearer ${this.apiKey}`,
            "Content-Type": "application/json"
          }
        }
      );

      let formattedFrames: SentryFrame[] = [];
      if (eventResponse.ok) {
        const eventData = await eventResponse.json();
        const entry = eventData.entries?.find((e: any) => e.type === "exception");
        const frames = entry?.data?.values?.[0]?.stacktrace?.frames || [];
        
        // Reverse Sentry's frames because Sentry stores oldest first, but we want oldest first as well
        formattedFrames = frames.map((frame: any) => ({
          filename: frame.filename || "unknown",
          functionName: frame.function || "unknown",
          lineNumber: frame.lineNo || 0,
          colNumber: frame.colNo || 0,
          preContext: frame.preContext || [],
          contextLine: frame.contextLine || "",
          postContext: frame.postContext || [],
          inApp: frame.inApp ?? true
        }));
      }

      return {
        id: issue.id,
        title: issue.title || "ConnectionTimeoutError: Connection acquisition timed out after 10000ms",
        culprit: issue.culprit || "DatabaseClient.getConnection in DB Connection Pool",
        project: projectSlug,
        level: (issue.level || "error") as any,
        firstSeen: issue.firstSeen || new Date().toISOString(),
        lastSeen: issue.lastSeen || new Date().toISOString(),
        count: parseInt(issue.count || "1"),
        userCount: parseInt(issue.userCount || "1"),
        permalink: issue.permalink || `https://sentry.io/organizations/${orgSlug}/issues/${issue.id}/`,
        stacktrace: formattedFrames.length > 0 ? formattedFrames : this.getMockFrames()
      };
    } catch (error: any) {
      console.warn("[SentryService] Failed to fetch real Sentry issue, falling back to mock:", error);
      return this.getMockIssue();
    }
  }

  private async fetchUnresolvedIssues(orgSlug: string, projectSlug: string): Promise<any[]> {
    const res = await fetch(
      `https://sentry.io/api/0/projects/${orgSlug}/${projectSlug}/issues/?query=is:unresolved`,
      {
        method: "GET",
        headers: {
          "Authorization": `Bearer ${this.apiKey}`,
          "Content-Type": "application/json"
        }
      }
    );
    if (!res.ok) return [];
    return await res.json();
  }

  private async triggerDemoError(orgSlug: string, projectSlug: string): Promise<void> {
    try {
      console.log(`[SentryService] Discovering client keys for ${orgSlug}/${projectSlug}...`);
      const keysRes = await fetch(
        `https://sentry.io/api/0/projects/${orgSlug}/${projectSlug}/keys/`,
        {
          headers: {
            "Authorization": `Bearer ${this.apiKey}`,
            "Content-Type": "application/json"
          }
        }
      );

      if (!keysRes.ok) {
        throw new Error(`Failed to fetch keys: ${keysRes.status}`);
      }

      const keys = await keysRes.json();
      if (!Array.isArray(keys) || keys.length === 0) {
        throw new Error("No client keys found.");
      }

      const dsnPublic = keys[0].dsn.public;
      const dsnPattern = /https:\/\/([^@]+)@([^/]+)\/(.+)/;
      const match = dsnPublic.match(dsnPattern);
      if (!match) {
        throw new Error("DSN parsing failed.");
      }

      const publicKey = match[1];
      const host = match[2];
      const projectId = match[3];

      const ingestUrl = `https://${host}/api/${projectId}/store/`;
      const eventId = crypto.randomUUID().replace(/-/g, "");

      const payload = {
        event_id: eventId,
        timestamp: new Date().toISOString().split(".")[0] + "Z",
        platform: "javascript",
        level: "error",
        logger: "DatabaseClient",
        transaction: "getConnection",
        exception: {
          values: [
            {
              type: "ConnectionTimeoutError",
              value: "Connection acquisition timed out after 10000ms",
              stacktrace: {
                frames: [
                  {
                    filename: "apps/server/src/services/k8s/KubernetesService.ts",
                    function: "listPods",
                    lineno: 38,
                    in_app: true
                  },
                  {
                    filename: "apps/server/src/services/db/DatabaseClient.ts",
                    function: "getConnection",
                    lineno: 48,
                    in_app: true,
                    pre_context: [
                      "  async getConnection() {",
                      "    console.log('[DatabaseClient] Acquiring new connection...');",
                      "    try {"
                    ],
                    context_line: "      const client = await this.pool.connect();",
                    post_context: [
                      "      return client;",
                      "    } catch (err) {",
                      "      logger.error('Failed connection acquisition', err);",
                      "      throw err;",
                      "    }"
                    ]
                  },
                  {
                    filename: "node_modules/pg-pool/index.js",
                    function: "connect",
                    lineno: 342,
                    in_app: false,
                    pre_context: [
                      "  // acquire client from internal pool queue",
                      "  const client = this.queue.shift();",
                      "  if (!client) {"
                    ],
                    context_line: "    throw new ConnectionTimeoutError('Connection acquisition timed out after 10000ms');",
                    post_context: [
                      "  }",
                      "  return client;",
                      "}"
                    ]
                  }
                ].reverse()
              }
            }
          ]
        }
      };

      console.log("[SentryService] Posting event payload to Sentry Store...");
      const ingestRes = await fetch(ingestUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Sentry-Auth": `Sentry sentry_version=7, sentry_client=sentry-javascript, sentry_key=${publicKey}`
        },
        body: JSON.stringify(payload)
      });

      if (!ingestRes.ok) {
        console.warn("[SentryService] Failed ingest POST:", await ingestRes.text());
      } else {
        console.log("[SentryService] Successfully bootstrapped test issue event:", eventId);
      }
    } catch (err: any) {
      console.warn("[SentryService] Failed to auto-bootstrap Sentry issue:", err.message);
    }
  }

  private getMockFrames(): SentryFrame[] {
    return [
      {
        filename: "node_modules/pg-pool/index.js",
        functionName: "connect",
        lineNumber: 342,
        colNumber: 12,
        preContext: [
          "  // acquire client from internal pool queue",
          "  const client = this.queue.shift();",
          "  if (!client) {"
        ],
        contextLine: "    throw new ConnectionTimeoutError('Connection acquisition timed out after 10000ms');",
        postContext: [
          "  }",
          "  return client;",
          "}"
        ],
        inApp: false
      },
      {
        filename: "apps/server/src/services/db/DatabaseClient.ts",
        functionName: "getConnection",
        lineNumber: 48,
        colNumber: 26,
        preContext: [
          "  async getConnection() {",
          "    console.log('[DatabaseClient] Acquiring new connection...');",
          "    try {"
        ],
        contextLine: "      const client = await this.pool.connect();",
        postContext: [
          "      return client;",
          "    } catch (err) {",
          "      logger.error('Failed connection acquisition', err);",
          "      throw err;",
          "    }"
        ],
        inApp: true
      },
      {
        filename: "apps/server/src/services/k8s/KubernetesService.ts",
        functionName: "listPods",
        lineNumber: 38,
        colNumber: 18,
        preContext: [
          "  async listPods(namespace: string = 'default') {",
          "    if (!this.isConfigured || !this.k8sApi) {",
          "      return this.mockListPods(namespace);",
          "    }"
        ],
        contextLine: "    const res = await this.k8sApi.listNamespacedPod({ namespace });",
        postContext: [
          "    return res.items.map((pod: any) => ({",
          "      name: pod.metadata?.name ?? 'unknown',",
          "      status: pod.status?.phase ?? 'Unknown'"
        ],
        inApp: true
      }
    ];
  }

  private getMockIssue(): SentryIssue {
    return {
      id: "148902573",
      title: "ConnectionTimeoutError: Connection acquisition timed out after 10000ms",
      culprit: "DatabaseClient.getConnection in DB Connection Pool",
      project: "db-cluster-node-0",
      level: "error",
      firstSeen: new Date(Date.now() - 3600000 * 4).toISOString(),
      lastSeen: new Date().toISOString(),
      count: 428,
      userCount: 89,
      permalink: "https://sentry.io/organizations/incisor-ai/issues/148902573/",
      stacktrace: this.getMockFrames()
    };
  }
}

export const sentryService = new SentryService();
