"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { motion } from "framer-motion";
import { AlertTriangle, ArrowUpRight, Gauge, RefreshCw, Search, ShieldAlert, Siren, Trash2, LayoutGrid, Pin } from "lucide-react";
import { Area, AreaChart, BarChart, Bar, LineChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { Badge } from "@/components/ui/Badge";
import { Panel } from "@/components/ui/Panel";
import { Button } from "@/components/ui/Button";

export function DashboardPage() {
  const [query, setQuery] = useState("");
  const latencyRef = useRef<number[]>([]);

  const { data = [], isLoading, refetch, isFetching } = useQuery({
    queryKey: ["incidents"],
    queryFn: async () => {
      const start = performance.now();
      const result = await api.incidents();
      const elapsed = Math.round(performance.now() - start);
      latencyRef.current = [...latencyRef.current.slice(-19), elapsed]; // keep last 20
      return result;
    },
    refetchInterval: 25_000
  });

  const { data: widgets = [], refetch: refetchWidgets } = useQuery({
    queryKey: ["widgets"],
    queryFn: () => api.getWidgets(),
    refetchInterval: 30_000
  });

  async function handleUnpin(id: string, title: string) {
    try {
      await api.unpinWidget(id);
      toast.success(`Unpinned "${title}" from dashboard`);
      refetchWidgets();
    } catch (err) {
      toast.error("Failed to unpin widget");
    }
  }

  const filtered = useMemo(
    () => data.filter((item) => `${item.title} ${item.service} ${item.owner}`.toLowerCase().includes(query.toLowerCase())),
    [data, query]
  );

  const critical = data.filter((item) => item.severity === "critical").length;
  const totalOccurrences = data.reduce((sum, item) => sum + item.occurrences, 0);

  // Compute median latency from actual fetch times
  const medianLatency = useMemo(() => {
    const arr = [...latencyRef.current].sort((a, b) => a - b);
    if (arr.length === 0) return "—";
    const mid = Math.floor(arr.length / 2);
    const ms = arr.length % 2 === 0 ? Math.round((arr[mid - 1]! + arr[mid]!) / 2) : arr[mid]!;
    return `${ms}ms`;
  }, [data]); // recalc whenever data changes (after each fetch)

  // Build alert velocity chart from live incident data grouped into 15-min time buckets
  const chartData = useMemo(() => {
    if (data.length === 0) return [];

    // Parse all lastSeen timestamps and bucket them
    const bucketMap = new Map<string, number>();
    const timestamps = data.map((inc) => new Date(inc.lastSeen).getTime()).sort((a, b) => a - b);

    // Create 15-min buckets spanning the range of incident times
    const earliest = timestamps[0]!;
    const latest = timestamps[timestamps.length - 1]!;
    const bucketMs = 15 * 60 * 1000; // 15 minutes

    // Extend range by one bucket on each side for padding
    const start = earliest - bucketMs;
    const end = latest + bucketMs;

    for (let t = start; t <= end; t += bucketMs) {
      const date = new Date(t);
      const label = date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
      bucketMap.set(label, 0);
    }

    // Count incidents per bucket
    for (const ts of timestamps) {
      const bucketStart = Math.floor((ts - start) / bucketMs) * bucketMs + start;
      const date = new Date(bucketStart);
      const label = date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
      bucketMap.set(label, (bucketMap.get(label) ?? 0) + 1);
    }

    return Array.from(bucketMap.entries()).map(([t, count]) => ({ t, incidents: count }));
  }, [data]);

  return (
    <div className="space-y-5">
      <header className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="text-sm font-medium uppercase tracking-[0.24em] text-emerald-700">
            Live incident intelligence
          </motion.div>
          <h1 className="mt-3 text-4xl font-semibold tracking-tight text-slate-800 md:text-6xl">Command center for production truth.</h1>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-500">
            Coral MCP joins Sentry, GitHub, PagerDuty, Datadog, and Slack into one fast RCA workflow.
          </p>
        </div>
        <Button onClick={() => refetch()} disabled={isFetching}>
          <RefreshCw className={`h-4 w-4 ${isFetching ? "animate-spin" : ""}`} />
          Refresh
        </Button>
      </header>

      <div className="grid gap-4 md:grid-cols-3">
        <MetricCard icon={<Siren className="h-5 w-5" />} label="Critical incidents" value={critical} accent="text-rose-500" bg="bg-rose-50" />
        <MetricCard icon={<ShieldAlert className="h-5 w-5" />} label="Total occurrences" value={totalOccurrences.toLocaleString()} accent="text-emerald-600" bg="bg-emerald-50" />
        <MetricCard icon={<Gauge className="h-5 w-5" />} label="Median API latency" value={medianLatency} accent="text-violet-500" bg="bg-violet-50" />
      </div>

      <Panel>
          <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-lg font-semibold text-slate-800">Incident stream</h2>
              <p className="text-sm text-slate-500">Auto-refreshing every 25 seconds</p>
            </div>
            <label className="flex items-center gap-2 rounded-md border border-slate-200 bg-white/60 px-3 py-2 text-sm text-slate-600">
              <Search className="h-4 w-4 text-slate-400" />
              <input value={query} onChange={(event) => setQuery(event.target.value)} className="w-56 bg-transparent outline-none placeholder:text-slate-400" placeholder="Search incidents" />
            </label>
          </div>
          <div className="overflow-hidden rounded-lg border border-slate-200">
            <table className="w-full min-w-[720px] border-collapse text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-[0.18em] text-slate-500">
                <tr>
                  <th className="px-4 py-3">Incident</th>
                  <th className="px-4 py-3">Severity</th>
                  <th className="px-4 py-3">Service</th>
                  <th className="px-4 py-3">Events</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {isLoading ? (
                  <tr><td className="px-4 py-8 text-slate-500" colSpan={6}>Loading incident mesh...</td></tr>
                ) : filtered.length === 0 ? (
                  <tr><td className="px-4 py-8 text-slate-500" colSpan={6}>No incidents match this filter.</td></tr>
                ) : (
                  filtered.map((incident) => (
                    <tr key={incident.id} className="bg-transparent transition hover:bg-slate-50/60">
                      <td className="px-4 py-4">
                        <div className="font-medium text-slate-800">{incident.title}</div>
                        <div className="text-xs text-slate-500">{incident.owner} • {new Date(incident.lastSeen).toLocaleTimeString()}</div>
                      </td>
                      <td className="px-4 py-4"><Badge variant={incident.severity}>{incident.severity}</Badge></td>
                      <td className="px-4 py-4 text-slate-600">{incident.service}</td>
                      <td className="px-4 py-4 text-slate-600">{incident.occurrences.toLocaleString()}</td>
                      <td className="px-4 py-4 text-slate-600">{incident.status}</td>
                      <td className="px-4 py-4 text-right">
                        <Link href={`/incidents/${incident.id}`} className="inline-flex items-center gap-1 text-emerald-600 hover:text-emerald-800">
                          Investigate <ArrowUpRight className="h-4 w-4" />
                        </Link>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Panel>

      <Panel>
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-emerald-600" />
              <h2 className="text-lg font-semibold text-slate-800">Alert velocity</h2>
            </div>
            <span className="text-xs text-slate-400">Grouped by 15-min windows from incident timestamps</span>
          </div>
          <div className="h-72">
            {chartData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData} margin={{ top: 10, right: 20, left: -10, bottom: 0 }}>
                  <defs>
                    <linearGradient id="incidents" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#6ee7b7" stopOpacity={0.5} />
                      <stop offset="95%" stopColor="#6ee7b7" stopOpacity={0.05} />
                    </linearGradient>
                  </defs>
                  <XAxis dataKey="t" tick={{ fill: "#64748b", fontSize: 11 }} axisLine={false} tickLine={false} interval={"preserveStartEnd"} />
                  <YAxis tick={{ fill: "#64748b", fontSize: 11 }} axisLine={false} tickLine={false} width={35} allowDecimals={false} />
                  <Tooltip contentStyle={{ background: "#ffffff", border: "1px solid #e2e8f0", borderRadius: 8, color: "#334155", fontSize: 12 }} />
                  <Area type="monotone" dataKey="incidents" stroke="#059669" fill="url(#incidents)" strokeWidth={2.5} dot={false} activeDot={{ r: 5, fill: "#059669", stroke: "#fff", strokeWidth: 2 }} />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full items-center justify-center text-sm text-slate-400">Loading velocity data...</div>
            )}
          </div>
        </Panel>

      {/* Pinned Widgets Section */}
      {widgets && widgets.length > 0 && (
        <div className="space-y-4 pt-2">
          <div className="flex items-center gap-2">
            <Pin className="h-5 w-5 text-emerald-600" />
            <h2 className="text-xl font-semibold text-slate-800">Pinned metrics</h2>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {widgets.map((widget: any) => (
              <PinnedWidgetCard
                key={widget.id}
                widget={widget}
                onUnpin={handleUnpin}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function MetricCard({ icon, label, value, accent, bg }: { icon: React.ReactNode; label: string; value: string | number; accent: string; bg: string }) {
  return (
    <Panel className="relative overflow-hidden">
      <div className="absolute right-0 top-0 h-20 w-20 rounded-bl-full bg-slate-100/60" />
      <div className={`mb-5 inline-flex rounded-md p-2 ${bg} ${accent}`}>{icon}</div>
      <div className="text-3xl font-semibold text-slate-800">{value}</div>
      <div className="mt-1 text-sm text-slate-500">{label}</div>
    </Panel>
  );
}

// ─── Pinned Widget Card Component ──────────────────────────────────────────

function PinnedWidgetCard({
  widget,
  onUnpin
}: {
  widget: { id: string; title: string; query: string; chartType: string; createdAt: string };
  onUnpin: (id: string, title: string) => void;
}) {
  const { data, isLoading, error, refetch, isFetching } = useQuery({
    queryKey: ["widget-data", widget.id],
    queryFn: () => api.sql(widget.query),
    refetchInterval: 15_000
  });

  const chartData = useMemo(() => {
    if (!data || !data.rows || data.rows.length === 0) return [];
    return data.rows.map((row) => {
      const parsedRow: Record<string, any> = {};
      Object.entries(row).forEach(([key, val]) => {
        if (typeof val === "string" && !isNaN(Number(val)) && val.trim() !== "") {
          parsedRow[key] = Number(val);
        } else {
          parsedRow[key] = val;
        }
      });
      return parsedRow;
    });
  }, [data]);

  const { xAxisKey, yAxisKeys } = useMemo(() => {
    if (!data || !data.columns || data.columns.length === 0) {
      return { xAxisKey: "", yAxisKeys: [] };
    }
    const cols = data.columns;
    const xAxisKey = cols[0] ?? "";
    const yAxisKeys = cols.slice(1).filter((col) => {
      if (!data.rows || data.rows.length === 0) return true;
      const sample = data.rows[0]?.[col];
      return typeof sample === "number" || (typeof sample === "string" && !isNaN(Number(sample)));
    });

    if (yAxisKeys.length === 0 && cols.length > 1) {
      yAxisKeys.push(cols[1]!);
    }

    return { xAxisKey, yAxisKeys };
  }, [data]);

  const colors = ["#10b981", "#6366f1", "#f59e0b", "#ec4899", "#8b5cf6"];

  return (
    <Panel className="relative overflow-hidden flex flex-col min-h-[300px]">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h3 className="text-sm font-semibold text-slate-800 line-clamp-1">{widget.title}</h3>
          <p className="text-[10px] text-slate-400 capitalize">{widget.chartType} chart • live sql</p>
        </div>
        <div className="flex items-center gap-1">
          <button
            onClick={() => refetch()}
            disabled={isFetching}
            className="h-7 w-7 inline-flex items-center justify-center rounded text-slate-400 hover:text-slate-600 transition disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isFetching ? "animate-spin" : ""}`} />
          </button>
          <button
            onClick={() => onUnpin(widget.id, widget.title)}
            className="h-7 w-7 inline-flex items-center justify-center rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50/50 transition"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div className="flex-1 min-h-[180px] flex items-center justify-center">
        {isLoading ? (
          <div className="flex flex-col items-center gap-2 text-xs text-slate-400">
            <RefreshCw className="h-5 w-5 animate-spin text-emerald-600" />
            <span>Compiling Live SQL...</span>
          </div>
        ) : error ? (
          <div className="text-center p-4">
            <p className="text-xs font-semibold text-rose-500">Query failed</p>
            <p className="text-[10px] text-slate-400 mt-1 line-clamp-2">{error instanceof Error ? error.message : "Unknown error"}</p>
          </div>
        ) : !data || data.rows.length === 0 ? (
          <div className="text-center text-xs text-slate-400">No results found for this metric.</div>
        ) : widget.chartType === "table" || yAxisKeys.length === 0 ? (
          <div className="w-full overflow-auto rounded border border-slate-100 max-h-[180px]">
            <table className="w-full text-left text-[11px]">
              <thead className="bg-slate-50 text-[10px] uppercase font-bold text-slate-500 sticky top-0">
                <tr>
                  {data.columns.map((col) => (
                    <th key={col} className="px-2 py-1.5 whitespace-nowrap">{col}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {data.rows.slice(0, 10).map((row, idx) => (
                  <tr key={idx} className="hover:bg-slate-50/50">
                    {data.columns.map((col) => (
                      <td key={col} className="px-2 py-1 truncate text-slate-600 whitespace-nowrap max-w-[120px]">
                        {String(row[col] ?? "")}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : widget.chartType === "bar" ? (
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 5, right: 5, left: -25, bottom: 0 }}>
              <XAxis dataKey={xAxisKey} tick={{ fill: "#94a3b8", fontSize: 10 }} tickLine={false} axisLine={false} />
              <YAxis tick={{ fill: "#94a3b8", fontSize: 10 }} tickLine={false} axisLine={false} allowDecimals={false} />
              <Tooltip contentStyle={{ fontSize: 11, borderRadius: 6 }} />
              {yAxisKeys.map((key, idx) => (
                <Bar key={key} dataKey={key} fill={colors[idx % colors.length]} radius={[4, 4, 0, 0]} />
              ))}
            </BarChart>
          </ResponsiveContainer>
        ) : widget.chartType === "line" ? (
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={chartData} margin={{ top: 5, right: 5, left: -25, bottom: 0 }}>
              <XAxis dataKey={xAxisKey} tick={{ fill: "#94a3b8", fontSize: 10 }} tickLine={false} axisLine={false} />
              <YAxis tick={{ fill: "#94a3b8", fontSize: 10 }} tickLine={false} axisLine={false} allowDecimals={false} />
              <Tooltip contentStyle={{ fontSize: 11, borderRadius: 6 }} />
              {yAxisKeys.map((key, idx) => (
                <Line key={key} type="monotone" dataKey={key} stroke={colors[idx % colors.length]} strokeWidth={2} dot={{ r: 3 }} activeDot={{ r: 5 }} />
              ))}
            </LineChart>
          </ResponsiveContainer>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chartData} margin={{ top: 5, right: 5, left: -25, bottom: 0 }}>
              <defs>
                {yAxisKeys.map((key, idx) => (
                  <linearGradient key={key} id={`color-${key}`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={colors[idx % colors.length]} stopOpacity={0.4} />
                    <stop offset="95%" stopColor={colors[idx % colors.length]} stopOpacity={0.01} />
                  </linearGradient>
                ))}
              </defs>
              <XAxis dataKey={xAxisKey} tick={{ fill: "#94a3b8", fontSize: 10 }} tickLine={false} axisLine={false} />
              <YAxis tick={{ fill: "#94a3b8", fontSize: 10 }} tickLine={false} axisLine={false} allowDecimals={false} />
              <Tooltip contentStyle={{ fontSize: 11, borderRadius: 6 }} />
              {yAxisKeys.map((key, idx) => (
                <Area key={key} type="monotone" dataKey={key} stroke={colors[idx % colors.length]} fill={`url(#color-${key})`} strokeWidth={2} />
              ))}
            </AreaChart>
          </ResponsiveContainer>
        )}
      </div>

      <div className="mt-3 border-t border-slate-50 pt-2 flex items-center justify-between text-[9px] text-slate-400 font-mono">
        <span className="truncate max-w-[80%]" title={widget.query}>{widget.query}</span>
        <span className="shrink-0">{new Date(widget.createdAt).toLocaleDateString()}</span>
      </div>
    </Panel>
  );
}
