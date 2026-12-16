import type {
  CommitCorrelation,
  CorrelationData,
  Incident,
  MetricAnomaly,
  RelatedAlert,
  SlackMessage,
  SourceHealth,
  SqlResult,
} from "@incisor/types";

export const DEMO_INCIDENTS: Incident[] = [
  {
    id: "inc_checkout_502",
    title: "Checkout API 502 spike after deploy",
    service: "checkout-api",
    severity: "critical",
    status: "investigating",
    firstSeen: "2026-05-25T07:32:00.000Z",
    lastSeen: "2026-05-25T08:08:00.000Z",
    occurrences: 1842,
    owner: "payments-platform",
    fingerprint: "sentry:checkout-api:502:payment-intent",
  },
  {
    id: "inc_rate_limiter",
    title: "Global API rate limiter dropping valid traffic",
    service: "api-gateway",
    severity: "critical",
    status: "open",
    firstSeen: "2026-05-25T08:15:00.000Z",
    lastSeen: "2026-05-25T08:22:00.000Z",
    occurrences: 14250,
    owner: "platform-edge",
    fingerprint: "sentry:api-gateway:429:redis",
  },
  {
    id: "inc_db_cluster",
    title: "Database connection timeout and CrashLoopBackOff",
    service: "db-cluster",
    severity: "critical",
    status: "open",
    firstSeen: "2026-05-25T08:30:00.000Z",
    lastSeen: "2026-05-25T08:35:00.000Z",
    occurrences: 15,
    owner: "infrastructure",
    fingerprint: "k8s:db-cluster-node-0:crashloopbackoff",
  },
  {
    id: "inc_auth_latency",
    title: "Auth token verification p95 regression",
    service: "identity-edge",
    severity: "high",
    status: "open",
    firstSeen: "2026-05-25T06:48:00.000Z",
    lastSeen: "2026-05-25T08:03:00.000Z",
    occurrences: 712,
    owner: "identity",
    fingerprint: "datadog:identity-edge:p95",
  },
  {
    id: "inc_billing_sync",
    title: "Stripe webhook sync failing for PRO subscriptions",
    service: "billing-service",
    severity: "high",
    status: "open",
    firstSeen: "2026-05-25T02:00:00.000Z",
    lastSeen: "2026-05-25T08:25:00.000Z",
    occurrences: 48,
    owner: "growth",
    fingerprint: "datadog:billing-service:webhook-failures",
  },
  {
    id: "inc_ingest_queue",
    title: "Telemetry ingest queue saturation",
    service: "ingest-worker",
    severity: "medium",
    status: "mitigated",
    firstSeen: "2026-05-25T05:10:00.000Z",
    lastSeen: "2026-05-25T07:45:00.000Z",
    occurrences: 339,
    owner: "observability",
    fingerprint: "pagerduty:ingest-worker:queue-depth",
  },
];

const DEMO_COMMITS: Record<string, CommitCorrelation[]> = {
  inc_checkout_502: [
    {
      sha: "9f41c2a",
      message: "refactor payment intent retry envelope",
      author: "Mira Chen",
      repo: "coral/checkout",
      deployedAt: "2026-05-25T07:18:00.000Z",
      riskScore: 0.91,
      url: "https://github.com/coral/checkout/commit/9f41c2a",
    },
    {
      sha: "a72e31d",
      message: "tighten gateway timeout budget",
      author: "Ishan Rao",
      repo: "coral/checkout",
      deployedAt: "2026-05-25T07:12:00.000Z",
      riskScore: 0.76,
      url: "https://github.com/coral/checkout/commit/a72e31d",
    },
  ],
  inc_auth_latency: [
    {
      sha: "cf08aa1",
      message: "cache jwks lookup per tenant",
      author: "Lina Park",
      repo: "coral/identity",
      deployedAt: "2026-05-25T06:22:00.000Z",
      riskScore: 0.84,
      url: "https://github.com/coral/identity/commit/cf08aa1",
    },
  ],
  inc_rate_limiter: [
    {
      sha: "4b9d031",
      message: "update redis lua script for sliding window",
      author: "David Kim",
      repo: "coral/api-gateway",
      deployedAt: "2026-05-25T08:05:00.000Z",
      riskScore: 0.98,
      url: "https://github.com/coral/api-gateway/commit/4b9d031",
    },
  ],
  inc_billing_sync: [
    {
      sha: "1a2b3c4",
      message: "bump stripe-node to v14",
      author: "Alex G",
      repo: "coral/billing",
      deployedAt: "2026-05-24T18:00:00.000Z",
      riskScore: 0.65,
      url: "https://github.com/coral/billing/commit/1a2b3c4",
    },
  ],
  inc_db_cluster: [
    {
      sha: "e8d9f1a",
      message: "update db connection pool limits",
      author: "Sarah Jenkins",
      repo: "coral/infrastructure",
      deployedAt: "2026-05-25T08:20:00.000Z",
      riskScore: 0.95,
      url: "https://github.com/coral/infrastructure/commit/e8d9f1a",
    },
  ],
};

const DEMO_ALERTS: Record<string, RelatedAlert[]> = {
  inc_checkout_502: [
    { id: "pd-8412", source: "PagerDuty", title: "Checkout elevated 5xx burn rate", severity: "critical", timestamp: "2026-05-25T07:34:00.000Z", status: "triggered" },
    { id: "dd-9121", source: "Datadog", title: "payment_gateway_errors above baseline", severity: "critical", timestamp: "2026-05-25T07:31:00.000Z", status: "alert" },
    { id: "se-1188", source: "Sentry", title: "TimeoutError in createPaymentIntent", severity: "high", timestamp: "2026-05-25T07:33:00.000Z", status: "unresolved" },
  ],
  inc_auth_latency: [
    { id: "dd-4451", source: "Datadog", title: "identity-edge p95 > 900ms", severity: "high", timestamp: "2026-05-25T06:52:00.000Z", status: "alert" },
  ],
  inc_ingest_queue: [
    { id: "pd-2231", source: "PagerDuty", title: "Kafka ingest topic lag > 100k", severity: "medium", timestamp: "2026-05-25T05:15:00.000Z", status: "resolved" },
  ],
  inc_rate_limiter: [
    { id: "se-9912", source: "Sentry", title: "Redis Script Execution Error", severity: "critical", timestamp: "2026-05-25T08:16:00.000Z", status: "unresolved" },
  ],
  inc_billing_sync: [
    { id: "dd-3321", source: "Datadog", title: "Stripe webhook failure rate > 5%", severity: "high", timestamp: "2026-05-25T02:15:00.000Z", status: "alert" },
  ],
};

const DEMO_SLACK: Record<string, SlackMessage[]> = {
  inc_checkout_502: [
    { id: "sl-1", channel: "#inc-checkout", author: "nora", text: "Seeing retries stack up after the 12:48 IST deploy. Gateway is returning slower than usual.", timestamp: "2026-05-25T07:39:00.000Z", sentiment: "urgent" },
    { id: "sl-2", channel: "#inc-checkout", author: "mira", text: "9f41c2a touched retry envelope and may amplify timeout pressure. Preparing rollback candidate.", timestamp: "2026-05-25T07:43:00.000Z", sentiment: "urgent" },
    { id: "sl-3", channel: "#payments", author: "ishan", text: "Datadog shows payment_gateway_errors moving with checkout-api deploy marker.", timestamp: "2026-05-25T07:47:00.000Z", sentiment: "neutral" },
  ],
  inc_auth_latency: [
    { id: "sl-4", channel: "#identity", author: "sam", text: "Auth p95 latency is climbing. Does it correlate with the jwks cache rollout?", timestamp: "2026-05-25T06:55:00.000Z", sentiment: "neutral" },
  ],
  inc_rate_limiter: [
    { id: "sl-5", channel: "#api-ops", author: "david", text: "I think my sliding window Lua script is blocking everything. Reverting now.", timestamp: "2026-05-25T08:18:00.000Z", sentiment: "urgent" },
  ],
};

const DEMO_METRICS: Record<string, MetricAnomaly[]> = {
  inc_checkout_502: [
    { metric: "checkout.error_rate", service: "checkout-api", baseline: 0.4, observed: 8.7, unit: "percent", timestamp: "2026-05-25T07:35:00.000Z" },
    { metric: "gateway.timeout_ms_p95", service: "checkout-api", baseline: 420, observed: 2200, unit: "ms", timestamp: "2026-05-25T07:36:00.000Z" },
  ],
  inc_auth_latency: [
    { metric: "auth.verify_token_p95", service: "identity-edge", baseline: 180, observed: 940, unit: "ms", timestamp: "2026-05-25T06:53:00.000Z" },
  ],
  inc_rate_limiter: [
    { metric: "gateway.429_responses", service: "api-gateway", baseline: 5, observed: 14250, unit: "count", timestamp: "2026-05-25T08:16:00.000Z" },
  ],
};

const DEMO_SOURCES: SourceHealth[] = [
  { source: "Sentry", healthy: true, latencyMs: 42 },
  { source: "GitHub", healthy: true, latencyMs: 68 },
  { source: "PagerDuty", healthy: true, latencyMs: 55 },
  { source: "Datadog", healthy: true, latencyMs: 81 },
  { source: "Slack", healthy: true, latencyMs: 37 },
  { source: "Coral", healthy: true, latencyMs: 24 },
];

export function getDemoCorrelation(id: string): CorrelationData {
  const incident = DEMO_INCIDENTS.find((i) => i.id === id) ?? DEMO_INCIDENTS[0]!;
  const commits = DEMO_COMMITS[incident.id] ?? [];
  const alerts = DEMO_ALERTS[incident.id] ?? [];
  const slack = DEMO_SLACK[incident.id] ?? [];
  const metrics = DEMO_METRICS[incident.id] ?? [];
  return {
    incident,
    commits,
    alerts,
    slack,
    metrics,
    confidenceScore: commits[0]?.riskScore ?? 0.85,
    sources: DEMO_SOURCES,
  };
}

export const DEMO_SCHEMA = [
  {
    name: "incidents",
    columns: [
      { name: "id", type: "TEXT" },
      { name: "title", type: "TEXT" },
      { name: "service", type: "TEXT" },
      { name: "severity", type: "TEXT" },
      { name: "status", type: "TEXT" },
      { name: "occurrences", type: "INTEGER" },
      { name: "owner", type: "TEXT" },
    ],
  },
  {
    name: "commits",
    columns: [
      { name: "sha", type: "TEXT" },
      { name: "incident_id", type: "TEXT" },
      { name: "message", type: "TEXT" },
      { name: "author", type: "TEXT" },
      { name: "repo", type: "TEXT" },
      { name: "risk_score", type: "REAL" },
    ],
  },
  {
    name: "alerts",
    columns: [
      { name: "id", type: "TEXT" },
      { name: "incident_id", type: "TEXT" },
      { name: "source", type: "TEXT" },
      { name: "title", type: "TEXT" },
      { name: "severity", type: "TEXT" },
      { name: "status", type: "TEXT" },
    ],
  },
];

export function runDemoSql(query: string): SqlResult {
  const q = query.toLowerCase();
  let rows: Record<string, unknown>[] = [];
  if (q.includes("from commits")) {
    rows = Object.entries(DEMO_COMMITS).flatMap(([incident_id, list]) =>
      list.map((c) => ({ sha: c.sha, incident_id, message: c.message, author: c.author, repo: c.repo, risk_score: c.riskScore }))
    );
  } else if (q.includes("from alerts")) {
    rows = Object.entries(DEMO_ALERTS).flatMap(([incident_id, list]) =>
      list.map((a) => ({ id: a.id, incident_id, source: a.source, title: a.title, severity: a.severity, status: a.status }))
    );
  } else {
    rows = DEMO_INCIDENTS.map((i) => ({
      id: i.id,
      title: i.title,
      service: i.service,
      severity: i.severity,
      status: i.status,
      occurrences: i.occurrences,
      owner: i.owner,
    }));
  }
  const columns = rows[0] ? Object.keys(rows[0]) : ["id", "title"];
  return { columns, rows, durationMs: 4, cached: true };
}

export function getDemoCopilotSql(prompt: string): { query: string } {
  const p = prompt.toLowerCase();
  if (p.includes("commit") || p.includes("risk")) {
    return { query: "SELECT sha, incident_id, author, message, risk_score FROM commits ORDER BY risk_score DESC;" };
  }
  if (p.includes("alert")) {
    return { query: "SELECT id, incident_id, source, title, severity, status FROM alerts;" };
  }
  return { query: "SELECT id, title, service, severity, status, occurrences FROM incidents ORDER BY occurrences DESC;" };
}

export function getDemoChatResponse(message: string) {
  const m = message.toLowerCase();
  if (m.includes("rate") || m.includes("429") || m.includes("gateway")) {
    return {
      text: "The **Global API rate limiter** (`inc_rate_limiter`) has 14,250 occurrences in `api-gateway`. Commit `4b9d031` by David Kim updated the Redis Lua sliding-window script 10 minutes before the spike.",
    };
  }
  if (m.includes("db") || m.includes("database") || m.includes("crash")) {
    return {
      text: "`inc_db_cluster` is a critical CrashLoopBackOff on `db-cluster` following commit `e8d9f1a` (`update db connection pool limits` by Sarah Jenkins, risk score 0.95).",
    };
  }
  return {
    text: "There are **3 critical** incidents active right now: **Checkout API 502 spike** (`inc_checkout_502`, 1,842 events), **Global API rate limiter** (`inc_rate_limiter`, 14,250 events), and **Database CrashLoopBackOff** (`inc_db_cluster`). High-risk commits `9f41c2a` and `4b9d031` are the top root-cause candidates.",
  };
}

export function getDemoRcaText(data: CorrelationData): string {
  const topCommit = data.commits[0];
  return [
    `### Root Cause Analysis: ${data.incident.title}`,
    `**Service:** \`${data.incident.service}\` · **Severity:** ${data.incident.severity.toUpperCase()} · **Events:** ${data.incident.occurrences.toLocaleString()}`,
    "",
    topCommit
      ? `**Primary Suspect:** Commit \`${topCommit.sha}\` (*"${topCommit.message}"*) by **${topCommit.author}** in \`${topCommit.repo}\` (risk score **${Math.round(topCommit.riskScore * 100)}%**), deployed shortly before the anomaly window.`
      : `**Primary Suspect:** Downstream saturation and error-budget burn on \`${data.incident.service}\`.`,
    "",
    "**Correlated Signals:**",
    ...data.alerts.map((a) => `- **${a.source}:** ${a.title} (${a.status})`),
    ...data.metrics.map((m) => `- **Metric \`${m.metric}\`:** ${m.observed} ${m.unit} vs baseline ${m.baseline} ${m.unit}`),
    "",
    "**Recommended Action:** Roll back the suspect deploy and monitor 5xx/latency recovery over the next 5 minutes.",
  ].join("\n");
}
