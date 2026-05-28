import type { CorrelationData, Incident, SqlResult } from "@incisor/types";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

async function json<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_URL}${path}`, {
    ...init,
    headers: { "content-type": "application/json", ...init?.headers }
  });
  if (!response.ok) throw new Error(await response.text());
  return response.json() as Promise<T>;
}

export const api = {
  incidents: () => json<Incident[]>("/api/incidents"),
  correlate: (id: string) => json<CorrelationData>(`/api/incidents/${id}/correlate`),
  schema: () => json<Array<{ name: string; columns: Array<{ name: string; type: string }> }>>("/api/sql/schema"),
  sql: (query: string) => json<SqlResult>("/api/sql/query", { method: "POST", body: JSON.stringify({ query }) }),
  copilot: (prompt: string) => json<{ query: string }>("/api/sql/copilot", { method: "POST", body: JSON.stringify({ prompt }) }),
  chat: (message: string) => json<{
    text: string;
    card?: { type: string; props: Record<string, unknown> };
  }>("/api/chat", { method: "POST", body: JSON.stringify({ message }) }),
  declareIncident: (payload: { incidentId: string; title: string; severity: string; rcaSummary?: string }) =>
    json<{ success: boolean; channelName: string; channelId?: string; url?: string; message: string; actions: Array<{ type: string; [key: string]: unknown }> }>(
      "/api/actions/declare-incident",
      { method: "POST", body: JSON.stringify(payload) }
    ),
  getWidgets: () => json<Array<{ id: string; title: string; query: string; chartType: string; createdAt: string }>>("/api/actions/widgets"),
  pinWidget: (payload: { title: string; query: string; chartType?: string }) =>
    json<{ success: boolean; widget: { id: string; title: string; query: string; chartType: string; createdAt: string } }>(
      "/api/actions/pin-widget",
      { method: "POST", body: JSON.stringify(payload) }
    ),
  unpinWidget: (id: string) => json<{ success: boolean }>(`/api/actions/unpin-widget/${id}`, { method: "DELETE" }),
  revertCommit: (payload: { sha: string; repo: string; incidentId?: string; author?: string }) =>
    json<{
      success: boolean;
      revert: { prNumber: number; branch: string; sha: string; repo: string; timestamp: string; url: string };
      message: string;
      actions: Array<{ type: string; [key: string]: unknown }>;
    }>("/api/actions/revert-commit", { method: "POST", body: JSON.stringify(payload) }),
  subscribeAnomalies(onAlert: (alert: any) => void): EventSource {
    console.log(`[SSE] 📡 Connecting to anomaly stream: ${API_URL}/api/events/anomalies`);
    const es = new EventSource(`${API_URL}/api/events/anomalies`, { withCredentials: true });
    
    es.onopen = () => {
      console.log(`[SSE] ✅ Anomaly stream connection successfully established!`);
    };

    es.onerror = (err) => {
      console.error(`[SSE] ❌ EventSource stream error:`, err);
    };

    es.addEventListener("anomaly", (event) => {
      console.log(`[SSE] 📥 Received proactive anomaly raw payload:`, event.data);
      try {
        const data = JSON.parse(event.data);
        onAlert(data);
      } catch (e) {
        console.error(`[SSE] ⚠️ Failed to parse anomaly payload JSON:`, e);
      }
    });

    return es;
  },
  async rca(incidentId: string, correlationData: CorrelationData, onChunk: (chunk: string) => void) {
    const response = await fetch(`${API_URL}/api/rca/generate`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ incidentId, correlationData })
    });
    if (!response.ok || !response.body) throw new Error(await response.text());
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      onChunk(decoder.decode(value, { stream: true }));
    }
  },
  restartPod: (name: string, namespace: string = "default") =>
    json<{ success: boolean; message: string }>("/api/actions/k8s/restart-pod", {
      method: "POST",
      body: JSON.stringify({ name, namespace })
    }),
  createLinearTicket: (title: string, description: string) =>
    json<{ success: boolean; message: string; ticket: { id: string; url: string; identifier: string } }>("/api/actions/linear/create-ticket", {
      method: "POST",
      body: JSON.stringify({ title, description })
    })
};
