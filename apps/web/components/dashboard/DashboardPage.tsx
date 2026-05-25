"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { motion } from "framer-motion";
import { AlertTriangle, ArrowUpRight, Gauge, RefreshCw, Search, ShieldAlert, Siren } from "lucide-react";
import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { api } from "@/lib/api";
import { Badge } from "@/components/ui/Badge";
import { Panel } from "@/components/ui/Panel";
import { Button } from "@/components/ui/Button";

const chart = [
  { t: "07:15", incidents: 4 },
  { t: "07:30", incidents: 12 },
  { t: "07:45", incidents: 28 },
  { t: "08:00", incidents: 21 },
  { t: "08:15", incidents: 17 },
  { t: "08:30", incidents: 9 }
];

export function DashboardPage() {
  const [query, setQuery] = useState("");
  const { data = [], isLoading, refetch, isFetching } = useQuery({
    queryKey: ["incidents"],
    queryFn: api.incidents,
    refetchInterval: 25_000
  });

  const filtered = useMemo(
    () => data.filter((item) => `${item.title} ${item.service} ${item.owner}`.toLowerCase().includes(query.toLowerCase())),
    [data, query]
  );

  const critical = data.filter((item) => item.severity === "critical").length;
  const totalOccurrences = data.reduce((sum, item) => sum + item.occurrences, 0);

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
        <MetricCard icon={<Gauge className="h-5 w-5" />} label="Median query cache" value="<200ms" accent="text-violet-500" bg="bg-violet-50" />
      </div>

      <div className="grid gap-4 xl:grid-cols-[1.35fr_0.65fr]">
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
          <div className="mb-3 flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-emerald-600" />
            <h2 className="text-lg font-semibold text-slate-800">Alert velocity</h2>
          </div>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chart}>
                <defs>
                  <linearGradient id="incidents" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#6ee7b7" stopOpacity={0.5} />
                    <stop offset="95%" stopColor="#6ee7b7" stopOpacity={0.05} />
                  </linearGradient>
                </defs>
                <XAxis dataKey="t" tick={{ fill: "#64748b", fontSize: 12 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: "#64748b", fontSize: 12 }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={{ background: "#ffffff", border: "1px solid #e2e8f0", borderRadius: 8, color: "#334155" }} />
                <Area type="monotone" dataKey="incidents" stroke="#059669" fill="url(#incidents)" strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Panel>
      </div>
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
