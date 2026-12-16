"use client";

import Link from "next/link";
import { useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import ReactMarkdown from "react-markdown";
import { motion } from "framer-motion";
import {
  BrainCircuit,
  GitCommit,
  MessageSquareText,
  RadioTower,
  Sparkles,
  TrendingUp,
  Copy,
  Download,
} from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Panel } from "@/components/ui/Panel";
import { CorrelationGraph } from "./CorrelationGraph";

export function IncidentDetailPage({ id }: { id: string }) {
  const [report, setReport] = useState("");
  const [generating, setGenerating] = useState(false);
  const { data, isLoading, refetch } = useQuery({
    queryKey: ["correlation", id],
    queryFn: () => api.correlate(id),
  });
  const key = "incisor.report." + id;
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  useEffect(() => {
    setReport(sessionStorage.getItem(key) || "");
    const saved = sessionStorage.getItem(key + ".draft");
    setDraft(saved ?? "");
    setEditing(saved !== null);
  }, [key]);

  function save(value: string) {
    setReport(value);
    setEditing(false);
    sessionStorage.setItem(key, value);
    sessionStorage.removeItem(key + ".draft");
  }
  async function generate() {
    if (!data || generating || editing) return;
    if (report && !confirm("Replace the saved report with a new analysis?")) return;
    setGenerating(true);
    try {
      let result = "";
      await api.rca(id, data, (chunk) => {
        result += chunk;
      });
      if (!result.trim()) throw new Error("Empty analysis. Try again.");
      save(result);
      toast.success("RCA generated");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "RCA generation failed");
    } finally {
      setGenerating(false);
    }
  }

  async function copyRca() {
    try {
      await navigator.clipboard.writeText(report);
      toast.success("Copied to clipboard");
    } catch {
      toast.error("Clipboard unavailable. Download the report instead.");
    }
  }

  function downloadRca() {
    const blob = new Blob([report], { type: "text/markdown" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `rca-${id}.md`;
    a.click();
    URL.revokeObjectURL(url);
  }

  if (isLoading) return <Panel>Loading incident evidence…</Panel>;
  if (!data)
    return (
      <Panel>
        <h1 className="mb-3 text-lg font-semibold">Incident unavailable</h1>
        <Button onClick={() => refetch()}>Retry</Button>{" "}
        <Link href="/" className="ml-3 underline">
          Back to dashboard
        </Link>
      </Panel>
    );

  return (
    <div className="space-y-5">
      <Link href="/" className="inline-block text-sm font-medium text-emerald-700">
        ← Dashboard
      </Link>
      <header className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
        <div>
          <div className="flex items-center gap-3">
            <Badge variant={data.incident.severity}>{data.incident.severity}</Badge>
            <span className="text-sm text-slate-500">{data.incident.service}</span>
          </div>
          <h1 className="mt-3 text-2xl sm:text-4xl font-semibold tracking-tight text-slate-800">
            {data.incident.title}
          </h1>
          <p className="mt-2 text-sm text-slate-500">
            {data.incident.occurrences.toLocaleString()} occurrences • confidence{" "}
            {Math.round(data.confidenceScore * 100)}% • owner {data.incident.owner}
          </p>
        </div>
        <Button className="primary shrink-0" onClick={generate} disabled={generating || editing}>
          <Sparkles className="h-4 w-4" />
          {generating ? "Generating..." : report ? "Regenerate RCA" : "Generate RCA"}
        </Button>
      </header>

      {(report || editing || generating) && (
        <Panel>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="flex items-center gap-2 text-lg font-semibold">
              <BrainCircuit size={20} />
              Root cause analysis
            </h2>
            {!generating && !editing && (
              <div className="flex flex-wrap gap-2">
                <Button
                  onClick={() => {
                    setDraft(report);
                    setEditing(true);
                  }}
                >
                  Edit report
                </Button>
                <Button onClick={copyRca}>
                  <Copy size={15} />
                  Copy
                </Button>
                <Button onClick={downloadRca}>
                  <Download size={15} />
                  Download
                </Button>
              </div>
            )}
          </div>
          {generating && <p role="status">Reviewing incident evidence…</p>}
          {editing ? (
            <>
              <textarea
                className="my-4 h-80 w-full rounded-lg border p-3 font-mono text-sm"
                aria-label="Report Markdown"
                value={draft}
                onChange={(e) => {
                  setDraft(e.target.value);
                  sessionStorage.setItem(key + ".draft", e.target.value);
                }}
              />
              <Button className="primary" disabled={!draft.trim()} onClick={() => save(draft)}>
                Save report
              </Button>{" "}
              <Button
                onClick={() => {
                  sessionStorage.removeItem(key + ".draft");
                  setEditing(false);
                }}
              >
                Cancel
              </Button>
            </>
          ) : (
            <div className="report">
              <ReactMarkdown disallowedElements={["img"]}>{report}</ReactMarkdown>
            </div>
          )}
          <p className="mt-4 text-xs text-slate-500">
            Reports and edits are kept in this browser tab. Download a copy to keep it after closing.
          </p>
        </Panel>
      )}
      <CorrelationGraph data={data} />

      <div className="grid gap-4 xl:grid-cols-[0.95fr_1.05fr]">
        <div className="space-y-4">
          <Section title="Suspected commits" icon={<GitCommit className="h-4 w-4" />}>
            {!data.commits.length && <p className="text-sm text-slate-500">No linked records.</p>}
            {data.commits.map((commit) => (
              <motion.a
                key={commit.sha}
                href={commit.url}
                target="_blank"
                className="block rounded-md border border-slate-200 bg-slate-50/60 p-4 transition hover:border-emerald-300 hover:bg-emerald-50/40"
                whileHover={{ y: -2 }}
              >
                <div className="flex items-center justify-between gap-3">
                  <code className="text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded text-xs">
                    {commit.sha}
                  </code>
                  <span className="text-xs text-slate-500">{Math.round(commit.riskScore * 100)}% risk</span>
                </div>
                <div className="mt-2 font-medium text-slate-800">{commit.message}</div>
                <div className="mt-1 text-xs text-slate-500">
                  {commit.author} • {commit.repo} • {new Date(commit.deployedAt).toLocaleString()}
                </div>
              </motion.a>
            ))}
          </Section>

          <Section title="Alert timeline" icon={<RadioTower className="h-4 w-4" />}>
            {!data.alerts.length && <p className="text-sm text-slate-500">No linked records.</p>}
            {data.alerts.map((alert) => (
              <div key={alert.id} className="relative border-l-2 border-emerald-200 pb-4 pl-4 last:pb-0">
                <div className="absolute -left-1.5 top-1 h-3 w-3 rounded-full bg-emerald-400 shadow-glow" />
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant={alert.severity}>{alert.source}</Badge>
                  <span className="text-xs text-slate-500">
                    {new Date(alert.timestamp).toLocaleTimeString()}
                  </span>
                </div>
                <div className="mt-2 text-sm text-slate-700">{alert.title}</div>
              </div>
            ))}
          </Section>
        </div>

        <div className="space-y-4">
          <Section title="Slack context" icon={<MessageSquareText className="h-4 w-4" />}>
            {!data.slack.length && <p className="text-sm text-slate-500">No linked records.</p>}
            {data.slack.map((message) => (
              <div key={message.id} className="rounded-md bg-slate-50/80 p-4">
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span>
                    {message.channel} / {message.author}
                  </span>
                  <span>{new Date(message.timestamp).toLocaleTimeString()}</span>
                </div>
                <p className="mt-2 text-sm leading-6 text-slate-700">{message.text}</p>
              </div>
            ))}
          </Section>

          <Section title="Metric anomalies" icon={<TrendingUp className="h-4 w-4" />}>
            <div className="grid gap-3 sm:grid-cols-2">
              {!data.metrics.length && <p className="text-sm text-slate-500">No linked records.</p>}
              {data.metrics.map((metric) => (
                <div key={metric.metric} className="rounded-md border border-slate-200 bg-white/60 p-4">
                  <div className="text-sm font-medium text-slate-700">{metric.metric}</div>
                  <div className="mt-3 text-2xl font-semibold text-emerald-600">
                    {metric.observed}
                    {metric.unit}
                  </div>
                  <div className="text-xs text-slate-500">
                    baseline {metric.baseline}
                    {metric.unit}
                  </div>
                </div>
              ))}
            </div>
          </Section>
        </div>
      </div>
    </div>
  );
}

function Section({
  title,
  icon,
  children,
}: {
  title: string;
  icon: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <Panel>
      <div className="mb-4 flex items-center gap-2">
        <span className="text-emerald-600">{icon}</span>
        <h2 className="text-lg font-semibold text-slate-800">{title}</h2>
      </div>
      <div className="space-y-3">{children}</div>
    </Panel>
  );
}
