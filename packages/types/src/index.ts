export type Severity = "critical" | "high" | "medium" | "low";

export type Incident = {
  id: string;
  title: string;
  service: string;
  severity: Severity;
  status: "open" | "investigating" | "mitigated" | "resolved";
  firstSeen: string;
  lastSeen: string;
  occurrences: number;
  owner: string;
  fingerprint: string;
};

export type CommitCorrelation = {
  sha: string;
  message: string;
  author: string;
  repo: string;
  deployedAt: string;
  riskScore: number;
  url: string;
};

export type RelatedAlert = {
  id: string;
  source: "PagerDuty" | "Datadog" | "Sentry";
  title: string;
  severity: Severity;
  timestamp: string;
  status: string;
};

export type SlackMessage = {
  id: string;
  channel: string;
  author: string;
  text: string;
  timestamp: string;
  sentiment: "urgent" | "neutral" | "resolved";
};

export type MetricAnomaly = {
  metric: string;
  service: string;
  baseline: number;
  observed: number;
  unit: string;
  timestamp: string;
};

export type CorrelationData = {
  incident: Incident;
  commits: CommitCorrelation[];
  alerts: RelatedAlert[];
  slack: SlackMessage[];
  metrics: MetricAnomaly[];
  confidenceScore: number;
  sources: SourceHealth[];
};

export type SourceHealth = {
  source: "Sentry" | "GitHub" | "PagerDuty" | "Datadog" | "Slack" | "Coral";
  healthy: boolean;
  latencyMs: number;
  message?: string;
};

export type SqlResult = {
  columns: string[];
  rows: Record<string, unknown>[];
  durationMs: number;
  cached: boolean;
};

export type RcaRequest = {
  incidentId: string;
  correlationData: CorrelationData;
};
