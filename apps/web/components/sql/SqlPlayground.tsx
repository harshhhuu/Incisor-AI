"use client";

import { useState } from "react";
import CodeMirror from "@uiw/react-codemirror";
import { sql } from "@codemirror/lang-sql";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Database, Play, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/Button";
import { Panel } from "@/components/ui/Panel";

const starter = `select i.id, i.title, i.severity, i.service, c.sha, c.risk_score
from incidents i
left join commits c on c.incident_id = i.id
order by i.last_seen desc`;

export function SqlPlayground() {
  const [query, setQuery] = useState(starter);
  const [history, setHistory] = useState<string[]>([starter]);
  const { data: schema = [] } = useQuery({ queryKey: ["schema"], queryFn: api.schema });
  const mutation = useMutation({
    mutationFn: api.sql,
    onSuccess: (_data, sqlText) => setHistory((items) => [sqlText, ...items.filter((item) => item !== sqlText)].slice(0, 6)),
    onError: (error) => toast.error(error instanceof Error ? error.message : "Query failed")
  });

  return (
    <div className="space-y-5">
      <header>
        <div className="text-sm font-medium uppercase tracking-[0.24em] text-accent">Coral SQL playground</div>
        <h1 className="mt-3 text-4xl font-semibold tracking-tight text-white">Ask across every incident source.</h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-400">Safe read-only SQL with destructive statement blocking, caching, and query timeouts.</p>
      </header>

      <div className="grid gap-4 xl:grid-cols-[1fr_320px]">
        <Panel className="overflow-hidden p-0">
          <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
            <div className="flex items-center gap-2 text-sm text-slate-300">
              <ShieldCheck className="h-4 w-4 text-accent" />
              Read-only execution
            </div>
            <Button onClick={() => mutation.mutate(query)} disabled={mutation.isPending}>
              <Play className="h-4 w-4" />
              Run
            </Button>
          </div>
          <CodeMirror
            value={query}
            height="320px"
            extensions={[sql()]}
            theme="dark"
            onChange={setQuery}
            basicSetup={{ lineNumbers: true, foldGutter: false }}
          />
        </Panel>

        <Panel>
          <div className="mb-4 flex items-center gap-2">
            <Database className="h-4 w-4 text-accent" />
            <h2 className="text-lg font-semibold text-white">Schema explorer</h2>
          </div>
          <div className="space-y-3">
            {schema.map((table) => (
              <details key={table.name} className="rounded-md border border-white/10 bg-white/[0.04] p-3" open={table.name === "incidents"}>
                <summary className="cursor-pointer text-sm font-medium text-white">{table.name}</summary>
                <div className="mt-3 space-y-1 text-xs text-slate-400">
                  {table.columns.map((column) => (
                    <div key={column.name} className="flex justify-between gap-3">
                      <span>{column.name}</span>
                      <code>{column.type}</code>
                    </div>
                  ))}
                </div>
              </details>
            ))}
          </div>
        </Panel>
      </div>

      <div className="grid gap-4 xl:grid-cols-[1fr_320px]">
        <Panel>
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-lg font-semibold text-white">Results</h2>
            {mutation.data && <span className="text-xs text-slate-500">{mutation.data.rows.length} rows • {mutation.data.durationMs}ms {mutation.data.cached ? "cached" : "fresh"}</span>}
          </div>
          <div className="overflow-auto rounded-lg border border-white/10">
            {mutation.data ? (
              <table className="w-full min-w-[720px] text-left text-sm">
                <thead className="bg-white/5 text-xs uppercase tracking-[0.18em] text-slate-500">
                  <tr>{mutation.data.columns.map((column) => <th key={column} className="px-3 py-3">{column}</th>)}</tr>
                </thead>
                <tbody className="divide-y divide-white/10">
                  {mutation.data.rows.map((row, index) => (
                    <tr key={index} className="hover:bg-white/[0.04]">
                      {mutation.data.columns.map((column) => <td key={column} className="max-w-[240px] truncate px-3 py-3 text-slate-300">{String(row[column] ?? "")}</td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <div className="p-8 text-center text-sm text-slate-400">Run a safe SELECT query to inspect correlated incident data.</div>
            )}
          </div>
        </Panel>
        <Panel>
          <h2 className="mb-4 text-lg font-semibold text-white">History</h2>
          <div className="space-y-2">
            {history.map((item, index) => (
              <button key={index} onClick={() => setQuery(item)} className="w-full rounded-md border border-white/10 bg-white/[0.04] p-3 text-left text-xs leading-5 text-slate-300 transition hover:border-accent/30">
                {item}
              </button>
            ))}
          </div>
        </Panel>
      </div>
    </div>
  );
}
