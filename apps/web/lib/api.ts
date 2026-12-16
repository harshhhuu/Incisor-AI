import type { CorrelationData, Incident, SqlResult } from "@incisor/types";
import {
  DEMO_INCIDENTS,
  DEMO_SCHEMA,
  getDemoChatResponse,
  getDemoCopilotSql,
  getDemoCorrelation,
  getDemoRcaText,
  runDemoSql,
} from "./demoData";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

function isStaticDemo(): boolean {
  return (
    typeof window !== "undefined" &&
    !window.location.hostname.includes("localhost") &&
    !window.location.hostname.includes("127.0.0.1") &&
    API_URL.includes("localhost")
  );
}

async function json<T>(path: string, init?: RequestInit, fallback?: () => T): Promise<T> {
  if (isStaticDemo() && fallback) {
    return fallback();
  }
  try {
    const response = await fetch(`${API_URL}${path}`, {
      ...init,
      headers: init?.body ? { "content-type": "application/json", ...init.headers } : init?.headers ?? {},
    });
    if (!response.ok) {
      const body = await response.json().catch(() => null);
      throw new Error(body?.error || "Request failed (" + response.status + "). Try again.");
    }
    return (await response.json()) as T;
  } catch (err) {
    if (fallback) {
      return fallback();
    }
    throw err;
  }
}

type PinnedWidget = { id: string; title: string; query: string; chartType: string; createdAt: string };
const demoWidgets: PinnedWidget[] = [
  {
    id: "w-demo-1",
    title: "Critical incidents by service",
    query: "SELECT service, occurrences FROM incidents ORDER BY occurrences DESC;",
    chartType: "bar",
    createdAt: "2026-05-25T08:00:00.000Z",
  },
];

export const api = {
  connection: () => json<{ local: boolean }>("/api/connection", undefined, () => ({ local: true })),
  incidents: () => json<Incident[]>("/api/incidents", undefined, () => DEMO_INCIDENTS),
  correlate: (id: string) => json<CorrelationData>(`/api/incidents/${id}/correlate`, undefined, () => getDemoCorrelation(id)),
  schema: () =>
    json<Array<{ name: string; columns: Array<{ name: string; type: string }> }>>(
      "/api/sql/schema",
      undefined,
      () => DEMO_SCHEMA
    ),
  sql: (query: string) =>
    json<SqlResult>("/api/sql/query", { method: "POST", body: JSON.stringify({ query }) }, () => runDemoSql(query)),
  copilot: (prompt: string) =>
    json<{ query: string }>("/api/sql/copilot", { method: "POST", body: JSON.stringify({ prompt }) }, () =>
      getDemoCopilotSql(prompt)
    ),
  chat: (message: string) =>
    json<{
      text: string;
      card?: { type: string; props: Record<string, unknown> };
    }>("/api/chat", { method: "POST", body: JSON.stringify({ message }) }, () => getDemoChatResponse(message)),
  declareIncident: (payload: { incidentId: string; title: string; severity: string; rcaSummary?: string }) =>
    json<{
      success: boolean;
      channelName: string;
      channelId?: string;
      url?: string;
      message: string;
      actions: Array<{ type: string; [key: string]: unknown }>;
    }>(
      "/api/actions/declare-incident",
      { method: "POST", body: JSON.stringify(payload) },
      () => ({
        success: true,
        channelName: `#inc-${payload.incidentId.replace("inc_", "")}`,
        message: `Demo: Declared ${payload.severity} incident channel for ${payload.title}`,
        actions: [{ type: "slack_channel_created" }],
      })
    ),
  getWidgets: () => json<PinnedWidget[]>("/api/actions/widgets", undefined, () => [...demoWidgets]),
  pinWidget: (payload: { title: string; query: string; chartType?: string }) =>
    json<{ success: boolean; widget: PinnedWidget }>(
      "/api/actions/pin-widget",
      { method: "POST", body: JSON.stringify(payload) },
      () => {
        const widget: PinnedWidget = {
          id: `w-${Date.now()}`,
          title: payload.title,
          query: payload.query,
          chartType: payload.chartType ?? "bar",
          createdAt: new Date().toISOString(),
        };
        demoWidgets.push(widget);
        return { success: true, widget };
      }
    ),
  unpinWidget: (id: string) =>
    json<{ success: boolean }>(`/api/actions/unpin-widget/${id}`, { method: "DELETE" }, () => {
      const idx = demoWidgets.findIndex((w) => w.id === id);
      if (idx >= 0) demoWidgets.splice(idx, 1);
      return { success: true };
    }),
  revertCommit: (payload: { sha: string; repo: string; incidentId?: string; author?: string }) =>
    json<{
      success: boolean;
      revert: { prNumber: number; branch: string; sha: string; repo: string; timestamp: string; url: string };
      message: string;
      actions: Array<{ type: string; [key: string]: unknown }>;
    }>(
      "/api/actions/revert-commit",
      { method: "POST", body: JSON.stringify(payload) },
      () => ({
        success: true,
        revert: {
          prNumber: 412,
          branch: `revert/${payload.sha}`,
          sha: payload.sha,
          repo: payload.repo,
          timestamp: new Date().toISOString(),
          url: `https://github.com/${payload.repo}/pull/412`,
        },
        message: `Demo: Opened revert PR #412 for ${payload.sha}`,
        actions: [{ type: "github_pr_opened" }],
      })
    ),
  subscribeAnomalies(onAlert: (alert: any) => void): EventSource {
    if (isStaticDemo()) {
      return { close: () => {}, addEventListener: () => {} } as unknown as EventSource;
    }
    const es = new EventSource(`${API_URL}/api/events/anomalies`, { withCredentials: true });
    es.addEventListener("anomaly", (event) => {
      try {
        onAlert(JSON.parse(event.data));
      } catch {
        // ignore malformed demo event
      }
    });
    return es;
  },
  async rca(incidentId: string, correlationData: CorrelationData, onChunk: (chunk: string) => void) {
    if (isStaticDemo()) {
      onChunk(getDemoRcaText(correlationData));
      return;
    }
    try {
      const response = await fetch(`${API_URL}/api/rca/generate`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ incidentId, correlationData }),
      });
      if (!response.ok || !response.body) throw new Error(await response.text());
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        onChunk(decoder.decode(value, { stream: true }));
      }
    } catch {
      onChunk(getDemoRcaText(correlationData));
    }
  },
  restartPod: (name: string, namespace: string = "default") =>
    json<{ success: boolean; message: string }>(
      "/api/actions/k8s/restart-pod",
      { method: "POST", body: JSON.stringify({ name, namespace }) },
      () => ({ success: true, message: `Demo: Restarted pod ${name} in ${namespace}` })
    ),
  createLinearTicket: (title: string, description: string) =>
    json<{ success: boolean; message: string; ticket: { id: string; url: string; identifier: string } }>(
      "/api/actions/linear/create-ticket",
      { method: "POST", body: JSON.stringify({ title, description }) },
      () => ({
        success: true,
        message: `Demo: Created Linear ticket COR-104`,
        ticket: { id: "lin-demo-104", url: "https://linear.app", identifier: "COR-104" },
      })
    ),
};
