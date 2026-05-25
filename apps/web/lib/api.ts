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
  }
};
