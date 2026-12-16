"use client";

import { useMemo, useEffect, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";

import {
  Activity,
  ArrowUpRight,
  CircleDot,
  RefreshCw,
  Search,
  Layers,
  Siren,
  Trash2,
  Pin,
  SlidersHorizontal,
  X,
  Clock3,
} from "lucide-react";
import {
  Area,
  AreaChart,
  BarChart,
  Bar,
  LineChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { Badge } from "@/components/ui/Badge";
import { Panel } from "@/components/ui/Panel";
import { Button } from "@/components/ui/Button";

export function DashboardPage() {
  const [query, setQuery] = useState("");
  const [severity, setSeverity] = useState("");
  const [status, setStatus] = useState("");
  const [times, setTimes] = useState<number[]>([]);
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    setQuery(params.get("q") || "");
    setSeverity(params.get("severity") || "");
    setStatus(params.get("status") || "");
  }, []);
  function filter(q: string, sev: string, state: string) {
    setQuery(q);
    setSeverity(sev);
    setStatus(state);
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (sev) params.set("severity", sev);
    if (state) params.set("status", state);
    window.history.replaceState(null, "", params.size ? "/?" + params : "/");
  }
  const {
    data = [],
    isLoading,
    isError,
    refetch,
    isFetching,
    dataUpdatedAt,
  } = useQuery({
    queryKey: ["incidents"],
    queryFn: async () => {
      const start = performance.now();
      const rows = await api.incidents();
      const elapsed = performance.now() - start;
      setTimes((prev) => [...prev.slice(-19), elapsed]);
      return rows;
    },
    refetchInterval: 10000,
  });

  const { data: widgets = [], refetch: refetchWidgets } = useQuery({
    queryKey: ["widgets"],
    staleTime: 0,
    queryFn: () => api.getWidgets(),
    refetchInterval: 30_000,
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

  const filtered = data.filter(
    (i) =>
      (!severity || severity === i.severity) &&
      (!status || status === i.status) &&
      [i.title, i.service, i.owner, i.id].join(" ").toLowerCase().includes(query.trim().toLowerCase()),
  );
  const sorted = [...times].sort((a, b) => a - b);
  const median = sorted.length
    ? Math.round((sorted[Math.floor(sorted.length / 2)]! + sorted[Math.floor((sorted.length - 1) / 2)]!) / 2)
    : null;
  const end = Math.max(...data.map((i) => Date.parse(i.lastSeen)).filter(Number.isFinite));
  // Fixed number of absolute time buckets, even when incidents span months.
  const step = 15 * 60000;
  const chart = Number.isFinite(end)
    ? Array.from({ length: 12 }, (_, i) => {
        const start = (Math.floor(end / step) - 11 + i) * step;
        return {
          t: new Date(start).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: false }),
          incidents: data.filter((r) => Date.parse(r.lastSeen) >= start && Date.parse(r.lastSeen) < start + step)
            .length,
        };
      })
    : [];
  const active = data.filter((i) => i.status === "open" || i.status === "investigating");
  const metrics = [
    {
      label: "Active incidents",
      value: active.length,
      icon: CircleDot,
      tone: "bg-emerald-100 text-emerald-700",
      note: active.filter((i) => i.status === "investigating").length + " investigating",
    },
    {
      label: "Critical incidents",
      value: active.filter((i) => i.severity === "critical").length,
      icon: Siren,
      tone: "bg-rose-100 text-rose-600",
      note: "Open or investigating",
    },
    {
      label: "Total occurrences",
      value: data.reduce((n, i) => n + i.occurrences, 0),
      icon: Layers,
      tone: "bg-violet-100 text-violet-700",
      note: "Across all listed incidents",
    },
  ];
  return (
    <div className="space-y-5">
      <header className="flex items-center justify-between gap-2 pb-1">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-4xl">Incident overview</h1>
          <div className="mt-2 flex items-center gap-2 text-xs text-slate-600 sm:text-sm">
            <Clock3 size={15} />{" "}
            {dataUpdatedAt
              ? "Updated " + new Date(dataUpdatedAt).toLocaleTimeString()
              : isLoading
                ? "Connecting…"
                : "Update unavailable"}
            <span className="hidden sm:inline">· Refreshes every 10s</span>
          </div>
        </div>
        <Button
          className="primary"
          onClick={() => {
            refetch();
            refetchWidgets();
          }}
          disabled={isFetching}
        >
          <RefreshCw size={16} className={isFetching ? "animate-spin" : ""} />
          Refresh
        </Button>
      </header>
      {isError && (
        <p role="alert" className="rounded-xl bg-rose-50 p-4 text-sm text-rose-800">
          Couldn’t load incidents. {dataUpdatedAt ? "Showing the last successful update. " : ""}Check the API
          connection and refresh.
        </p>
      )}
      <div className="grid grid-cols-3 gap-2 sm:gap-4 lg:grid-cols-[1fr_1fr_1fr_1.65fr]">
        {metrics.map(({ label, icon: Icon, value, tone, note }) => (
          <div className="glass p-3 sm:p-5" key={label}>
            <div className="flex flex-col gap-2 text-xs font-medium text-slate-600 sm:flex-row sm:items-center sm:gap-3 sm:text-sm">
              <span className={"grid h-8 w-8 place-items-center rounded-[10px] sm:h-9 sm:w-9 " + tone}>
                <Icon size={19} />
              </span>
              {label}
            </div>
            <div className="mt-3 text-2xl font-semibold tracking-tight sm:text-[34px] sm:leading-10">
              {dataUpdatedAt ? value.toLocaleString() : "—"}
            </div>
            <p className="mt-1 hidden text-xs text-slate-500 sm:block">{dataUpdatedAt ? note : "—"}</p>
          </div>
        ))}
        <div className="glass col-span-3 min-w-0 px-5 pt-4 lg:col-span-1">
          <div className="flex items-center justify-between gap-2 text-sm font-semibold">
            <span className="flex items-center gap-2">
              <Activity className="text-emerald-700" size={17} />
              Incident activity
            </span>
            <span className="text-xs font-normal text-slate-500">
              {Number.isFinite(end)
                ? new Date(end).toLocaleDateString([], { month: "short", day: "numeric" }) + " · "
                : ""}
              15 min
            </span>
          </div>
          <div className="mt-2 h-[100px]" title="Incidents by last seen time, ending at the latest record">
            {chart.length ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chart} margin={{ left: 6, right: 6, top: 6, bottom: 0 }}>
                  <defs>
                    <linearGradient id="activity" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#10b981" stopOpacity={0.4} />
                      <stop offset="100%" stopColor="#10b981" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <XAxis
                    dataKey="t"
                    tick={{ fontSize: 11, fill: "#64748b" }}
                    tickLine={false}
                    axisLine={false}
                    interval="preserveStartEnd"
                    minTickGap={30}
                  />
                  <Tooltip />
                  <Area
                    type="monotone"
                    dataKey="incidents"
                    strokeWidth={2.5}
                    stroke="#059669"
                    fill="url(#activity)"
                    isAnimationActive={false}
                  />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <p className="py-6 text-sm text-slate-500">{isLoading ? "Loading…" : "No activity available"}</p>
            )}
          </div>
        </div>
      </div>
      <section className="glass overflow-hidden">
        <div className="flex flex-wrap items-center gap-3 p-4 sm:p-5">
          <h2 className="mr-auto flex items-center gap-2 text-lg font-semibold">
            Incident stream{" "}
            <span className="rounded-lg bg-slate-100 px-2 py-0.5 text-sm text-slate-600">
              {dataUpdatedAt ? filtered.length : "—"}
            </span>
          </h2>
          <label className="flex w-full items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm sm:w-60">
            <Search size={16} className="text-slate-500" />
            <input
              type="search"
              value={query}
              onChange={(e) => filter(e.target.value, severity, status)}
              className="min-w-0 flex-1"
              aria-label="Search incidents"
              placeholder="Search incidents"
            />
          </label>
          <label className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm">
            <SlidersHorizontal size={15} />
            <select aria-label="Severity" value={severity} onChange={(e) => filter(query, e.target.value, status)}>
              <option value="">All severities</option>
              {["Critical", "High", "Medium", "Low"].map((v) => (
                <option key={v} value={v.toLowerCase()}>
                  {v}
                </option>
              ))}
            </select>
          </label>
          <select
            aria-label="Status"
            value={status}
            onChange={(e) => filter(query, severity, e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
          >
            <option value="">All statuses</option>
            {["Open", "Investigating", "Mitigated", "Resolved"].map((v) => (
              <option key={v} value={v.toLowerCase()}>
                {v}
              </option>
            ))}
          </select>
          {(query || severity || status) && (
            <button aria-label="Clear filters" className="p-1" onClick={() => filter("", "", "")}>
              <X size={18} />
            </button>
          )}
        </div>
        <table className="stream w-full text-left text-sm">
          <thead className="border-y border-slate-200/80 bg-slate-50/90 text-xs text-slate-600">
            <tr>
              {["Incident", "Severity", "Service", "Events", "Status", ""].map((v) => (
                <th key={v} className="px-5 py-3 font-medium">
                  {v}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filtered.map((i) => (
              <tr key={i.id} className="hover:bg-emerald-50/40">
                <td>
                  <Link className="font-semibold hover:text-emerald-700" href={"/incidents/" + i.id}>
                    {i.title}
                  </Link>
                  <div className="mt-1 text-xs text-slate-500">
                    {i.owner} ·{" "}
                    {new Date(i.lastSeen).toLocaleString([], {
                      day: "numeric",
                      month: "short",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </div>
                </td>
                <td>
                  <Badge variant={i.severity}>{i.severity}</Badge>
                </td>
                <td className="text-slate-600">{i.service}</td>
                <td className="tabular-nums">
                  {i.occurrences.toLocaleString()}
                  <span className="lg:hidden"> events</span>
                </td>
                <td>
                  <span className="flex items-center gap-2 capitalize">
                    <span
                      className={
                        "h-2 w-2 rounded-full " +
                        (i.status === "open"
                          ? "bg-amber-500"
                          : i.status === "investigating"
                            ? "bg-blue-500"
                            : "bg-emerald-500")
                      }
                    />
                    {i.status}
                  </span>
                </td>
                <td>
                  <Link
                    href={"/incidents/" + i.id}
                    aria-label={"Investigate " + i.title}
                    className="inline-flex items-center gap-1 font-medium text-emerald-700 hover:underline"
                  >
                    Investigate
                    <ArrowUpRight size={16} />
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!filtered.length && (
          <div className="p-8 text-center text-sm text-slate-600" role="status">
            {isLoading ? (
              "Loading incidents…"
            ) : isError ? (
              "Incident list unavailable"
            ) : data.length ? (
              <>
                No matching incidents.{" "}
                <button onClick={() => filter("", "", "")} className="text-emerald-700 underline">
                  Clear filters
                </button>
              </>
            ) : (
              "No incidents to review."
            )}
          </div>
        )}
        <footer className="flex justify-between border-t border-slate-100 px-5 py-3 text-xs text-slate-500">
          <span>
            {filtered.length} of {data.length} incidents
          </span>
          <span>Median API latency · {median === null ? "—" : median + " ms"}</span>
        </footer>
      </section>
      {/* Pinned Widgets Section */}
      {widgets && widgets.length > 0 && (
        <div className="space-y-4 pt-2">
          <div className="flex items-center gap-2">
            <Pin className="h-5 w-5 text-emerald-600" />
            <h2 className="text-xl font-semibold text-slate-800">Pinned metrics</h2>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {widgets.map((widget: any) => (
              <PinnedWidgetCard key={widget.id} widget={widget} onUnpin={handleUnpin} />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function PinnedWidgetCard({
  widget,
  onUnpin,
}: {
  widget: { id: string; title: string; query: string; chartType: string; createdAt: string };
  onUnpin: (id: string, title: string) => void;
}) {
  const { data, isLoading, error, refetch, isFetching } = useQuery({
    queryKey: ["widget-data", widget.id],
    queryFn: () => api.sql(widget.query),
    refetchInterval: 15_000,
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
            aria-label={"Refresh " + widget.title}
            onClick={() => refetch()}
            disabled={isFetching}
            className="h-7 w-7 inline-flex items-center justify-center rounded text-slate-400 hover:text-slate-600 transition disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isFetching ? "animate-spin" : ""}`} />
          </button>
          <button
            aria-label={"Unpin " + widget.title}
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
            <p className="text-[10px] text-slate-400 mt-1 line-clamp-2">
              {error instanceof Error ? error.message : "Unknown error"}
            </p>
          </div>
        ) : !data || data.rows.length === 0 ? (
          <div className="text-center text-xs text-slate-400">No results found for this metric.</div>
        ) : widget.chartType === "table" || yAxisKeys.length === 0 ? (
          <div className="w-full overflow-auto rounded border border-slate-100 max-h-[180px]">
            <table className="w-full text-left text-[11px]">
              <thead className="bg-slate-50 text-[10px] uppercase font-bold text-slate-500 sticky top-0">
                <tr>
                  {data.columns.map((col) => (
                    <th key={col} className="px-2 py-1.5 whitespace-nowrap">
                      {col}
                    </th>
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
              <XAxis
                dataKey={xAxisKey}
                tick={{ fill: "#94a3b8", fontSize: 10 }}
                tickLine={false}
                axisLine={false}
              />
              <YAxis
                tick={{ fill: "#94a3b8", fontSize: 10 }}
                tickLine={false}
                axisLine={false}
                allowDecimals={false}
              />
              <Tooltip contentStyle={{ fontSize: 11, borderRadius: 6 }} />
              {yAxisKeys.map((key, idx) => (
                <Bar key={key} dataKey={key} fill={colors[idx % colors.length]} radius={[4, 4, 0, 0]} />
              ))}
            </BarChart>
          </ResponsiveContainer>
        ) : widget.chartType === "line" ? (
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={chartData} margin={{ top: 5, right: 5, left: -25, bottom: 0 }}>
              <XAxis
                dataKey={xAxisKey}
                tick={{ fill: "#94a3b8", fontSize: 10 }}
                tickLine={false}
                axisLine={false}
              />
              <YAxis
                tick={{ fill: "#94a3b8", fontSize: 10 }}
                tickLine={false}
                axisLine={false}
                allowDecimals={false}
              />
              <Tooltip contentStyle={{ fontSize: 11, borderRadius: 6 }} />
              {yAxisKeys.map((key, idx) => (
                <Line
                  key={key}
                  type="monotone"
                  dataKey={key}
                  stroke={colors[idx % colors.length]}
                  strokeWidth={2}
                  dot={{ r: 3 }}
                  activeDot={{ r: 5 }}
                />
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
              <XAxis
                dataKey={xAxisKey}
                tick={{ fill: "#94a3b8", fontSize: 10 }}
                tickLine={false}
                axisLine={false}
              />
              <YAxis
                tick={{ fill: "#94a3b8", fontSize: 10 }}
                tickLine={false}
                axisLine={false}
                allowDecimals={false}
              />
              <Tooltip contentStyle={{ fontSize: 11, borderRadius: 6 }} />
              {yAxisKeys.map((key, idx) => (
                <Area
                  key={key}
                  type="monotone"
                  dataKey={key}
                  stroke={colors[idx % colors.length]}
                  fill={`url(#color-${key})`}
                  strokeWidth={2}
                />
              ))}
            </AreaChart>
          </ResponsiveContainer>
        )}
      </div>

      <div className="mt-3 border-t border-slate-50 pt-2 flex items-center justify-between text-[9px] text-slate-400 font-mono">
        <span className="truncate max-w-[80%]" title={widget.query}>
          {widget.query}
        </span>
        <span className="shrink-0">{new Date(widget.createdAt).toLocaleDateString()}</span>
      </div>
    </Panel>
  );
}
