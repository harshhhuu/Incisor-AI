"use client";

import { Button } from "@/components/ui/Button";
import { Panel } from "@/components/ui/Panel";
import { api } from "@/lib/api";
import { sql } from "@codemirror/lang-sql";
import { useMutation, useQuery } from "@tanstack/react-query";
import CodeMirror from "@uiw/react-codemirror";
import { Database, Play, ShieldCheck, Loader2 } from "lucide-react";
import { motion } from "framer-motion";
import { Fragment, useState } from "react";
import { toast } from "sonner";

const starter = `select i.id, i.title, i.severity, i.service, c.sha, c.risk_score
from incidents i
left join commits c on c.incident_id = i.id
order by i.last_seen desc`;

export function SqlPlayground() {
  const [query, setQuery] = useState(starter);
  const [history, setHistory] = useState<string[]>([starter]);
  const [expandedRow, setExpandedRow] = useState<number | null>(null);
  const [fieldFilter, setFieldFilter] = useState("");
  const [aiPrompt, setAiPrompt] = useState("");

  const { data: schema = [] } = useQuery({ queryKey: ["schema"], queryFn: api.schema });
  const mutation = useMutation({
    mutationFn: api.sql,
    onSuccess: (_data, sqlText) => {
      setHistory((items) => [sqlText, ...items.filter((item) => item !== sqlText)].slice(0, 6));
      setExpandedRow(null);
      setFieldFilter("");
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "Query failed")
  });

  const aiMutation = useMutation({
    mutationFn: api.copilot,
    onSuccess: (data) => {
      if (data.query) {
        setQuery(data.query);
        toast.success("AI SQL query generated!");
      }
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : "AI Copilot failed")
  });

  // Calculate visible columns to prevent page bloat
  const maxVisibleCols = 5;
  const allColumns = mutation.data?.columns ?? [];
  const visibleColumns = allColumns.length > 6 ? allColumns.slice(0, maxVisibleCols) : allColumns;
  const hasHiddenColumns = allColumns.length > visibleColumns.length;

  return (
    <div className="space-y-5">
      <header>
        <div className="text-sm font-medium uppercase tracking-[0.24em] text-emerald-700">Coral SQL playground</div>
        <h1 className="mt-3 text-4xl font-semibold tracking-tight text-slate-800">Ask across every incident source.</h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">Safe read-only SQL with destructive statement blocking, caching, and query timeouts.</p>
      </header>

      <div className="grid gap-4 xl:grid-cols-[1fr_320px]">
        <Panel className="overflow-hidden p-0">
          {/* AI SQL Generator Input Bar */}
          <div className="flex items-center gap-2 border-b border-slate-200/60 px-4 py-2.5 bg-emerald-50/5">
            <span className="text-[10px] font-bold text-emerald-800 bg-emerald-100/60 border border-emerald-200/50 px-1.5 py-0.5 rounded uppercase tracking-wider flex items-center gap-1 select-none">
              Create
            </span>
            <input
              type="text"
              placeholder="Ask AI to generate a query (e.g. 'Show me commits from github where risk score > 8')..."
              value={aiPrompt}
              onChange={(e) => setAiPrompt(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && aiPrompt.trim() && !aiMutation.isPending) {
                  aiMutation.mutate(aiPrompt);
                }
              }}
              className="flex-1 bg-transparent border-0 text-xs focus:outline-none placeholder:text-slate-400 text-slate-700 font-medium"
            />
            <Button
              onClick={() => aiPrompt.trim() && aiMutation.mutate(aiPrompt)}
              disabled={aiMutation.isPending || !aiPrompt.trim()}
              className="h-7 text-[10px] px-2.5 bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100/40 font-semibold"
            >
              {aiMutation.isPending ? "Generating..." : "Generate SQL"}
            </Button>
          </div>

          <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
            <div className="flex items-center gap-2 text-sm text-slate-600">
              <ShieldCheck className="h-4 w-4 text-emerald-600" />
              Read-only execution
            </div>
            <Button onClick={() => mutation.mutate(query)} disabled={mutation.isPending}>
              {mutation.isPending ? (
                <>
                  <motion.div animate={{ rotate: 360 }} transition={{ duration: 1, repeat: Infinity, ease: "linear" }}>
                    <Loader2 className="h-4 w-4" />
                  </motion.div>
                  Running...
                </>
              ) : (
                <>
                  <Play className="h-4 w-4" />
                  Run
                </>
              )}
            </Button>
          </div>
          <CodeMirror
            value={query}
            height="320px"
            extensions={[sql()]}
            theme="light"
            onChange={setQuery}
            basicSetup={{ lineNumbers: true, foldGutter: false }}
          />
        </Panel>

        <Panel>
          <div className="mb-4 flex items-center gap-2">
            <Database className="h-4 w-4 text-emerald-600" />
            <h2 className="text-lg font-semibold text-slate-800">Schema explorer</h2>
          </div>
          <div className="space-y-3">
            {schema.map((table) => (
              <details key={table.name} className="rounded-md border border-slate-200 bg-slate-50/60 p-3" open={table.name === "incidents"}>
                <summary className="cursor-pointer text-sm font-medium text-slate-700">{table.name}</summary>
                <div className="mt-3 space-y-1 text-xs text-slate-500">
                  {table.columns.map((column) => (
                    <div key={column.name} className="flex justify-between gap-3">
                      <span>{column.name}</span>
                      <code className="text-emerald-700">{column.type}</code>
                    </div>
                  ))}
                </div>
              </details>
            ))}
          </div>
        </Panel>
      </div>

      <div className="grid gap-4 xl:grid-cols-[1fr_320px]">
        <Panel className="min-w-0">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-lg font-semibold text-slate-800">Results</h2>
            {mutation.data && <span className="text-xs text-slate-500">{mutation.data.rows.length} rows • {mutation.data.durationMs}ms {mutation.data.cached ? "cached" : "fresh"}</span>}
          </div>

          {/* Column Overview Strip — shows all available columns at a glance */}
          {mutation.data && allColumns.length > 0 && (
            <div className="mb-4 rounded-lg border border-slate-200/60 bg-slate-50/40 px-4 py-3">
              <div className="mb-2 flex items-center gap-2">
                <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Available Columns</span>
                <span className="text-[10px] text-slate-400">({allColumns.length})</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {allColumns.map((col, i) => (
                  <span
                    key={col}
                    className={`inline-flex items-center rounded-full px-2.5 py-1 text-[10px] font-semibold tracking-wide transition-colors ${
                      i < visibleColumns.length
                        ? "bg-emerald-100/80 text-emerald-800 border border-emerald-200/60"
                        : "bg-slate-100 text-slate-500 border border-slate-200/40"
                    }`}
                  >
                    {col}
                  </span>
                ))}
              </div>
              {hasHiddenColumns && (
                <p className="mt-2 text-[10px] text-slate-400 flex items-center gap-1.5">
                  <span className="inline-block h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  <span className="text-emerald-600 font-semibold">{visibleColumns.length} columns</span> shown in table •
                  Click any row to view all <span className="font-semibold text-slate-600">{allColumns.length} fields</span> with search
                </p>
              )}
            </div>
          )}

          <div className="overflow-auto rounded-lg border border-slate-200">
            {mutation.isPending ? (
              <div className="flex flex-col items-center justify-center p-12 text-slate-500">
                <motion.div animate={{ rotate: 360 }} transition={{ duration: 1, repeat: Infinity, ease: "linear" }} className="mb-3">
                  <Loader2 className="h-8 w-8 text-emerald-500" />
                </motion.div>
                <p className="text-sm font-medium">Executing query across incident mesh...</p>
              </div>
            ) : mutation.data ? (
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase tracking-[0.18em] text-slate-500 border-b border-slate-100">
                  <tr>
                    {visibleColumns.map((column) => (
                      <th key={column} className="whitespace-nowrap px-4 py-3 font-semibold">{column}</th>
                    ))}
                    <th className="whitespace-nowrap px-4 py-3 font-semibold text-right text-emerald-600 w-[120px]">
                      {hasHiddenColumns ? `+${allColumns.length - visibleColumns.length} fields` : "Details"}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {mutation.data.rows.map((row, index) => {
                    const isExpanded = expandedRow === index;
                    return (
                      <Fragment key={index}>
                        <tr
                          onClick={() => setExpandedRow(isExpanded ? null : index)}
                          className={`group hover:bg-slate-50/80 cursor-pointer transition-colors ${isExpanded ? "bg-emerald-50/20" : ""
                            }`}
                        >
                          {visibleColumns.map((column) => (
                            <td
                              key={column}
                              className="max-w-[200px] truncate px-4 py-3.5 text-slate-600 font-medium"
                            >
                              {String(row[column] ?? "")}
                            </td>
                          ))}
                          <td className="px-4 py-3.5 text-right text-xs font-semibold whitespace-nowrap">
                            <span className={`inline-flex items-center gap-1 transition-colors ${isExpanded ? "text-emerald-700" : "text-slate-400 group-hover:text-emerald-600"}`}>
                              {isExpanded ? (
                                <>Collapse <span className="text-[10px]">▲</span></>
                              ) : (
                                <>View All <span className="text-[10px]">▼</span></>
                              )}
                            </span>
                          </td>
                        </tr>
                        {isExpanded && (
                          <tr key={`${index}-expanded`} className="bg-slate-50/30">
                            <td
                              colSpan={visibleColumns.length + 1}
                              className="px-6 py-5 border-t border-b border-slate-100"
                            >
                              <div className="flex flex-col gap-4">
                                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200/60 pb-3">
                                  <div className="text-xs font-bold text-slate-600 uppercase tracking-wider">
                                    All Row Fields ({allColumns.length} total)
                                  </div>
                                  <input
                                    type="text"
                                    placeholder="🔍 Search fields (e.g. author, url)..."
                                    value={fieldFilter}
                                    onChange={(e) => setFieldFilter(e.target.value)}
                                    onClick={(e) => e.stopPropagation()}
                                    className="w-full sm:w-64 rounded-md border border-slate-200 px-3 py-1.5 text-xs text-slate-800 shadow-sm focus:border-emerald-500 focus:outline-none placeholder:text-slate-400 bg-white"
                                  />
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3.5 max-h-[300px] overflow-y-auto pr-1">
                                  {Object.entries(row)
                                    .filter(([key, val]) => {
                                      if (!fieldFilter) return true;
                                      const search = fieldFilter.toLowerCase();
                                      return (
                                        key.toLowerCase().includes(search) ||
                                        String(val ?? "").toLowerCase().includes(search)
                                      );
                                    })
                                    .map(([key, val]) => (
                                      <div
                                        key={key}
                                        className="flex flex-col gap-1 p-3 rounded-lg bg-white border border-slate-100 shadow-sm transition hover:border-emerald-100"
                                      >
                                        <span className="font-semibold text-slate-400 uppercase tracking-wider text-[9px]">
                                          {key}
                                        </span>
                                        <span className="text-xs text-slate-800 break-all font-mono select-all">
                                          {val === null || val === undefined ? (
                                            <em className="text-slate-300">null</em>
                                          ) : (
                                            String(val)
                                          )}
                                        </span>
                                      </div>
                                    ))}
                                </div>
                              </div>
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            ) : (
              <div className="p-8 text-center text-sm text-slate-500">Run a safe SELECT query to inspect correlated incident data.</div>
            )}
          </div>
        </Panel>
        <Panel>
          <h2 className="mb-4 text-lg font-semibold text-slate-800">History</h2>
          <div className="space-y-2">
            {history.map((item, index) => (
              <button key={index} onClick={() => setQuery(item)} className="w-full rounded-md border border-slate-200 bg-slate-50/60 p-3 text-left text-xs leading-5 text-slate-600 transition hover:border-emerald-300 hover:bg-emerald-50/40">
                {item}
              </button>
            ))}
          </div>
        </Panel>
      </div>
    </div>
  );
}
