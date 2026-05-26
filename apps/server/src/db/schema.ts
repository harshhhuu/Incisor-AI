import { integer, real, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const incidents = sqliteTable("incidents", {
  id: text("id").primaryKey(),
  title: text("title").notNull(),
  service: text("service").notNull(),
  severity: text("severity").notNull(),
  status: text("status").notNull(),
  firstSeen: text("first_seen").notNull(),
  lastSeen: text("last_seen").notNull(),
  occurrences: integer("occurrences").notNull(),
  owner: text("owner").notNull(),
  fingerprint: text("fingerprint").notNull()
});

export const commits = sqliteTable("commits", {
  sha: text("sha").primaryKey(),
  incidentId: text("incident_id").notNull(),
  message: text("message").notNull(),
  author: text("author").notNull(),
  repo: text("repo").notNull(),
  deployedAt: text("deployed_at").notNull(),
  riskScore: real("risk_score").notNull(),
  url: text("url").notNull()
});

export const alerts = sqliteTable("alerts", {
  id: text("id").primaryKey(),
  incidentId: text("incident_id").notNull(),
  source: text("source").notNull(),
  title: text("title").notNull(),
  severity: text("severity").notNull(),
  timestamp: text("timestamp").notNull(),
  status: text("status").notNull()
});

export const slackMessages = sqliteTable("slack_messages", {
  id: text("id").primaryKey(),
  incidentId: text("incident_id").notNull(),
  channel: text("channel").notNull(),
  author: text("author").notNull(),
  text: text("text").notNull(),
  timestamp: text("timestamp").notNull(),
  sentiment: text("sentiment").notNull()
});

export const metricAnomalies = sqliteTable("metric_anomalies", {
  id: text("id").primaryKey(),
  incidentId: text("incident_id").notNull(),
  metric: text("metric").notNull(),
  service: text("service").notNull(),
  baseline: real("baseline").notNull(),
  observed: real("observed").notNull(),
  unit: text("unit").notNull(),
  timestamp: text("timestamp").notNull()
});

export const pinnedWidgets = sqliteTable("pinned_widgets", {
  id: text("id").primaryKey(),
  title: text("title").notNull(),
  query: text("query").notNull(),
  chartType: text("chart_type").notNull().default("bar"),
  createdAt: text("created_at").notNull()
});
