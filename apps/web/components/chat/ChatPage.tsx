"use client";

import { useState, useRef, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import ReactMarkdown from "react-markdown";
import {
  Send, Bot, User, Siren, AlertTriangle, Shield, Activity, Database,
  Hash, BrainCircuit, CheckCircle2, XCircle, Loader2, ChevronRight, Zap,
  GitPullRequestDraft, Undo2, ArrowUpRight, ExternalLink, RotateCcw
} from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { Panel } from "@/components/ui/Panel";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";

// ─── Types ───────────────────────────────────────────────────────────────────

type CardPayload = { type: string; props: Record<string, unknown> };

type ChatMessage = {
  id: string;
  role: "user" | "agent";
  text: string;
  card?: CardPayload | undefined;
  timestamp: Date;
};

// ─── Suggestions ─────────────────────────────────────────────────────────────

const quickActions = [
  { label: "Scan for anomalies", prompt: "Scan for bad deploys and metric anomalies" },
  { label: "Current status", prompt: "What's the current incident status?" },
  { label: "Source health", prompt: "Check source health" },
  { label: "Run RCA", prompt: "Run root cause analysis on the latest incident" },
  { label: "War room", prompt: "Declare a war room for the most critical incident" },
  { label: "GitHub commits", prompt: "Show me recent commits from GitHub" }
];

// ─── Main Component ──────────────────────────────────────────────────────────

export function ChatPage() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Load chat history from sessionStorage on mount, but clear if browser was refreshed
  useEffect(() => {
    if (typeof window !== "undefined") {
      const isReload = window.performance && 
        (window.performance.getEntriesByType("navigation")[0] as any)?.type === "reload";
      
      if (isReload) {
        sessionStorage.removeItem("incisor_chat_history");
      } else {
        const saved = sessionStorage.getItem("incisor_chat_history");
        if (saved) {
          try {
            const parsed = JSON.parse(saved);
            const messagesWithDates = parsed.map((msg: any) => ({
              ...msg,
              timestamp: new Date(msg.timestamp)
            }));
            setMessages(messagesWithDates);
          } catch (e) {
            console.error("Failed to parse saved chat history", e);
          }
        }
      }
    }
  }, []);

  // Save messages to sessionStorage on update
  useEffect(() => {
    if (typeof window !== "undefined") {
      if (messages.length > 0) {
        sessionStorage.setItem("incisor_chat_history", JSON.stringify(messages));
      } else {
        sessionStorage.removeItem("incisor_chat_history");
      }
    }
  }, [messages]);

  function clearHistory() {
    if (typeof window !== "undefined") {
      sessionStorage.removeItem("incisor_chat_history");
    }
    setMessages([]);
    toast.success("Chat history cleared!");
  }

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages]);

  // Anomaly stream listening disabled: now triggered manually via "/scan" or chat commands.

  async function sendMessage(text: string) {
    if (!text.trim() || isLoading) return;

    const userMsg: ChatMessage = {
      id: crypto.randomUUID(),
      role: "user",
      text: text.trim(),
      timestamp: new Date()
    };
    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setIsLoading(true);

    try {
      const response = await api.chat(text.trim());
      const agentMsg: ChatMessage = {
        id: crypto.randomUUID(),
        role: "agent",
        text: response.text,
        card: response.card,
        timestamp: new Date()
      };
      setMessages((prev) => [...prev, agentMsg]);
    } catch (error) {
      const errMsg: ChatMessage = {
        id: crypto.randomUUID(),
        role: "agent",
        text: `❌ ${error instanceof Error ? error.message : "Something went wrong. Please try again."}`,
        timestamp: new Date()
      };
      setMessages((prev) => [...prev, errMsg]);
    } finally {
      setIsLoading(false);
      inputRef.current?.focus();
    }
  }

  return (
    <div className="flex h-[calc(100vh-6rem)] flex-col">
      {/* Header */}
      <header className="shrink-0 flex items-start justify-between">
        <div>
          <div className="text-sm font-medium uppercase tracking-[0.24em] text-emerald-700">Agentic command interface</div>
          <h1 className="mt-3 text-4xl font-semibold tracking-tight text-slate-800">Talk to your incident mesh.</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">
            Ask questions, run queries, declare war rooms, and trigger actions — powered by a zero-cost local NLP engine.
          </p>
        </div>
        {messages.length > 0 && (
          <button
            onClick={clearHistory}
            className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-500 shadow-sm transition hover:bg-slate-50 hover:text-slate-700"
          >
            <RotateCcw className="h-3.5 w-3.5 animate-spin-reverse" />
            Clear Chat
          </button>
        )}
      </header>

      {/* Chat Area */}
      <Panel className="mt-5 flex flex-1 flex-col overflow-hidden p-0">
        {/* Messages */}
        <div ref={scrollRef} className="flex-1 overflow-y-auto px-6 py-6 space-y-4">
          {messages.length === 0 ? (
            <EmptyState onSelect={sendMessage} />
          ) : (
            <AnimatePresence initial={false}>
              {messages.map((msg) => (
                <MessageBubble key={msg.id} message={msg} onAction={sendMessage} />
              ))}
            </AnimatePresence>
          )}
          {isLoading && <TypingIndicator />}
        </div>

        {/* Input bar */}
        <div className="shrink-0 border-t border-slate-200/60 bg-slate-50/40 px-4 py-3">
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <input
                ref={inputRef}
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && sendMessage(input)}
                placeholder="Ask about incidents, run queries, or declare a war room..."
                className="w-full rounded-lg border border-slate-200 bg-white px-4 py-3 pr-12 text-sm text-slate-800 shadow-sm transition focus:border-emerald-400 focus:outline-none focus:ring-2 focus:ring-emerald-100 placeholder:text-slate-400"
                disabled={isLoading}
              />
              <kbd className="absolute right-3 top-1/2 -translate-y-1/2 hidden rounded border border-slate-200 bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-400 sm:inline-block">↵</kbd>
            </div>
            <Button
              onClick={() => sendMessage(input)}
              disabled={!input.trim() || isLoading}
              className="h-[46px] px-4"
            >
              {isLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            </Button>
          </div>
        </div>
      </Panel>
    </div>
  );
}

// ─── Empty State ─────────────────────────────────────────────────────────────

function EmptyState({ onSelect }: { onSelect: (prompt: string) => void }) {
  return (
    <div className="flex h-full flex-col items-center justify-center text-center">
      <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600 shadow-sm">
        <Zap className="h-7 w-7" />
      </div>
      <h3 className="text-lg font-semibold text-slate-800">IncisorAI Agent</h3>
      <p className="mt-2 max-w-md text-sm text-slate-500">
        I can query your incident mesh, analyze root causes, check source health, and declare war rooms — all from natural language.
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-2">
        {quickActions.map((action) => (
          <button
            key={action.label}
            onClick={() => onSelect(action.prompt)}
            className="rounded-full border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-600 shadow-sm transition hover:border-emerald-300 hover:bg-emerald-50/40 hover:text-emerald-700"
          >
            {action.label}
          </button>
        ))}
      </div>
    </div>
  );
}

// ─── Message Bubble ──────────────────────────────────────────────────────────

function MessageBubble({ message, onAction }: { message: ChatMessage; onAction: (prompt: string) => void }) {
  const isUser = message.role === "user";

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className={`flex gap-3 ${isUser ? "flex-row-reverse" : ""}`}
    >
      {/* Avatar */}
      <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
        isUser
          ? "bg-slate-800 text-white"
          : "bg-emerald-100 text-emerald-700"
      }`}>
        {isUser ? <User className="h-4 w-4" /> : <Bot className="h-4 w-4" />}
      </div>

      {/* Content */}
      <div className={`flex max-w-[75%] flex-col gap-2 ${isUser ? "items-end" : ""}`}>
        <div className={`rounded-xl px-4 py-3 text-sm leading-relaxed ${
          isUser
            ? "bg-slate-800 text-white"
            : "bg-white border border-slate-100 text-slate-700 shadow-sm"
        }`}>
          <ReactMarkdown
            components={{
              p: ({ children }) => <p className="mb-1 last:mb-0">{children}</p>,
              strong: ({ children }) => <strong className={isUser ? "text-white" : "text-slate-900"}>{children}</strong>,
              em: ({ children }) => <em className="text-slate-500">{children}</em>,
              code: ({ children }) => (
                <code className={`rounded px-1 py-0.5 text-xs font-mono ${isUser ? "bg-slate-700" : "bg-slate-100 text-emerald-700"}`}>
                  {children}
                </code>
              ),
              ul: ({ children }) => <ul className="mt-1 space-y-0.5 list-none">{children}</ul>,
              li: ({ children }) => <li className="text-sm">{children}</li>
            }}
          >
            {message.text}
          </ReactMarkdown>
        </div>

        {/* Generative UI Card */}
        {message.card && <GenerativeCard card={message.card} onAction={onAction} />}

        <span className="text-[10px] text-slate-400">
          {message.timestamp.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
        </span>
      </div>
    </motion.div>
  );
}

// ─── Typing Indicator ────────────────────────────────────────────────────────

function TypingIndicator() {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className="flex gap-3"
    >
      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700">
        <Bot className="h-4 w-4" />
      </div>
      <div className="flex items-center gap-1.5 rounded-xl border border-slate-100 bg-white px-4 py-3 shadow-sm">
        {[0, 1, 2].map((i) => (
          <motion.div
            key={i}
            animate={{ y: [0, -4, 0] }}
            transition={{ duration: 0.6, delay: i * 0.15, repeat: Infinity }}
            className="h-1.5 w-1.5 rounded-full bg-emerald-400"
          />
        ))}
      </div>
    </motion.div>
  );
}

// ─── Generative UI Card Router ───────────────────────────────────────────────

function GenerativeCard({ card, onAction }: { card: CardPayload; onAction: (prompt: string) => void }) {
  switch (card.type) {
    case "war-room":
      return <WarRoomActionCard props={card.props} />;
    case "query-result":
      return <QueryResultCard props={card.props} />;
    case "status":
      return <StatusCard props={card.props} />;
    case "source-health":
      return <SourceHealthCard props={card.props} />;
    case "rca":
      return <RcaCard props={card.props} />;
    case "proactive-revert":
      return <RevertCommitCard props={card.props} />;
    case "k8s-pod-status":
      return <K8sPodStatusCard props={card.props} />;
    case "create-ticket":
      return <LinearTicketCard props={card.props} />;
    case "sentry-trace":
      return <SentryTraceCard props={card.props} />;
    case "pinecone-memory":
      return <PineconeMemoryCard props={card.props} />;
    default:
      return null;
  }
}

// ─── War Room Action Card ────────────────────────────────────────────────────

function WarRoomActionCard({ props }: { props: Record<string, unknown> }) {
  const [executing, setExecuting] = useState(false);
  const [result, setResult] = useState<{ channelName: string; message: string; url?: string } | null>(null);

  const incidentId = String(props.incidentId ?? "");
  const title = String(props.title ?? "");
  const severity = String(props.severity ?? "high");
  const service = String(props.service ?? "");
  const occurrences = Number(props.occurrences ?? 0);

  async function declareIncident() {
    setExecuting(true);
    try {
      const response = await api.declareIncident({
        incidentId,
        title,
        severity,
        rcaSummary: `Auto-generated incident declaration for: ${title}`
      });
      setResult({ channelName: response.channelName, message: response.message, url: (response as any).url });
      toast.success("Incident declared successfully!");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to declare incident");
    } finally {
      setExecuting(false);
    }
  }

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      className="w-full rounded-xl border border-rose-200/60 bg-gradient-to-br from-white to-rose-50/30 p-5 shadow-sm"
    >
      <div className="flex items-center gap-2 mb-3">
        <Siren className="h-4 w-4 text-rose-500" />
        <span className="text-xs font-bold uppercase tracking-wider text-rose-600">War Room</span>
      </div>

      <h4 className="text-base font-semibold text-slate-800">{title}</h4>

      <div className="mt-3 flex flex-wrap gap-2">
        <Badge variant={severity as any}>{severity}</Badge>
        <span className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-1 text-[10px] font-semibold text-slate-600">
          {service}
        </span>
        <span className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-1 text-[10px] font-semibold text-slate-600">
          {occurrences.toLocaleString()} events
        </span>
      </div>

      {result ? (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="mt-4 rounded-lg border border-emerald-200/60 bg-emerald-50/60 p-3"
        >
          <div className="flex items-center gap-2 text-sm font-semibold text-emerald-800">
            <CheckCircle2 className="h-4 w-4" />
            Incident Declared
          </div>
          <div className="mt-2 flex items-center gap-2 text-xs text-slate-600">
            <Hash className="h-3 w-3 text-emerald-600" />
            <code className="rounded bg-emerald-100 px-1.5 py-0.5 text-emerald-800 font-mono text-[11px]">{result.channelName}</code>
          </div>
          <p className="mt-1.5 text-xs text-slate-500">{result.message}</p>
          {result.url && (
            <a
              href={result.url}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-emerald-500 to-teal-600 px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-emerald-200/40 transition hover:from-emerald-600 hover:to-teal-700 hover:shadow-emerald-300/50"
            >
              <Hash className="h-4 w-4" />
              Open Slack Channel
              <ArrowUpRight className="h-3.5 w-3.5" />
            </a>
          )}
        </motion.div>
      ) : (
        <button
          onClick={declareIncident}
          disabled={executing}
          className="mt-4 flex w-full items-center justify-center gap-2 rounded-lg bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-rose-700 disabled:opacity-60"
        >
          {executing ? (
            <>
              <motion.div
                animate={{ rotate: 360 }}
                transition={{ duration: 1, repeat: Infinity, ease: "linear" }}
              >
                <Loader2 className="h-4 w-4" />
              </motion.div>
              <span>Creating Slack channel...</span>
            </>
          ) : (
            <><Siren className="h-4 w-4" /> Declare Incident & Create Slack Channel</>
          )}
        </button>
      )}
    </motion.div>
  );
}

// ─── Query Result Card ───────────────────────────────────────────────────────

function QueryResultCard({ props }: { props: Record<string, unknown> }) {
  const columns = (props.columns as string[]) ?? [];
  const rows = (props.rows as Record<string, unknown>[]) ?? [];
  const query = String(props.query ?? "");
  const totalRows = Number(props.totalRows ?? rows.length);
  const durationMs = Number(props.durationMs ?? 0);

  const [isPinning, setIsPinning] = useState(false);
  const [showPinForm, setShowPinForm] = useState(false);
  const [widgetTitle, setWidgetTitle] = useState("");
  const [chartType, setChartType] = useState<"table" | "bar" | "line" | "area">("table");
  const [pinnedWidget, setPinnedWidget] = useState<any>(null);

  // Auto-generate a descriptive title from query if possible
  useEffect(() => {
    if (!widgetTitle) {
      if (query.toLowerCase().includes("github_commits")) {
        setWidgetTitle("GitHub Commit Logs");
        setChartType("table");
      } else if (query.toLowerCase().includes("incidents")) {
        setWidgetTitle("Incident Distribution");
        setChartType("bar");
      } else if (query.toLowerCase().includes("sentry")) {
        setWidgetTitle("Sentry Alert Latency");
        setChartType("line");
      } else {
        setWidgetTitle("SQL Query Metric");
        setChartType("table");
      }
    }
  }, [query, widgetTitle]);

  async function handlePin() {
    if (!widgetTitle.trim()) {
      toast.error("Please provide a title for the widget");
      return;
    }
    setIsPinning(true);
    try {
      const res = await api.pinWidget({
        title: widgetTitle.trim(),
        query,
        chartType
      });
      setPinnedWidget(res.widget);
      toast.success(`Pinned "${widgetTitle}" to dashboard!`);
      setShowPinForm(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to pin widget");
    } finally {
      setIsPinning(false);
    }
  }

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      className="w-full rounded-xl border border-slate-200/60 bg-white p-4 shadow-sm"
    >
      <div className="flex items-center gap-2 mb-3">
        <Database className="h-4 w-4 text-emerald-600" />
        <span className="text-xs font-bold uppercase tracking-wider text-emerald-700">Query Result</span>
        <span className="ml-auto text-[10px] text-slate-400">{totalRows} rows • {durationMs}ms</span>
      </div>

      <code className="block rounded-md bg-slate-50 border border-slate-100 px-3 py-2 text-[11px] text-slate-600 font-mono mb-3 break-all">
        {query}
      </code>

      {rows.length > 0 && (
        <div className="overflow-auto rounded-lg border border-slate-100 mb-3">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-[10px] uppercase tracking-wider text-slate-500">
              <tr>
                {columns.map((col) => (
                  <th key={col} className="whitespace-nowrap px-3 py-2 font-semibold">{col}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-50">
              {rows.slice(0, 5).map((row, i) => (
                <tr key={i} className="hover:bg-slate-50/60">
                  {columns.map((col) => (
                    <td key={col} className="max-w-[150px] truncate whitespace-nowrap px-3 py-2 text-slate-600">
                      {String(row[col] ?? "")}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {pinnedWidget ? (
        <div className="flex items-center gap-2 rounded-lg border border-emerald-200/60 bg-emerald-50/40 p-2.5 text-xs text-emerald-800">
          <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          <span>Pinned to dashboard successfully as <strong>"{pinnedWidget.title}"</strong> ({pinnedWidget.chartType})!</span>
        </div>
      ) : (
        <div className="mt-2 border-t border-slate-100 pt-3">
          {!showPinForm ? (
            <button
              onClick={() => setShowPinForm(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50 hover:text-slate-900"
            >
              <Zap className="h-3.5 w-3.5 text-emerald-600 animate-pulse" />
              Pin to Dashboard
            </button>
          ) : (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              className="space-y-3 rounded-lg bg-slate-50/80 p-3 border border-slate-200/50"
            >
              <div className="text-xs font-bold text-slate-700 uppercase tracking-wider">Configure Dashboard Widget</div>
              
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">Widget Title</label>
                <input
                  type="text"
                  value={widgetTitle}
                  onChange={(e) => setWidgetTitle(e.target.value)}
                  placeholder="E.g., Production Latency Spikes"
                  className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800 focus:border-emerald-400 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">Visualization Type</label>
                <div className="grid grid-cols-4 gap-1">
                  {(["table", "bar", "line", "area"] as const).map((type) => (
                    <button
                      key={type}
                      type="button"
                      onClick={() => setChartType(type)}
                      className={`rounded px-2 py-1 text-center text-[10px] font-bold capitalize transition ${
                        chartType === type
                          ? "bg-slate-800 text-white"
                          : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-100"
                      }`}
                    >
                      {type}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex gap-2 justify-end">
                <button
                  type="button"
                  onClick={() => setShowPinForm(false)}
                  className="rounded px-2.5 py-1 text-[11px] font-semibold text-slate-500 hover:text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handlePin}
                  disabled={isPinning}
                  className="inline-flex items-center gap-1 rounded bg-slate-800 px-3 py-1 text-[11px] font-semibold text-white shadow hover:bg-slate-900 disabled:opacity-50"
                >
                  {isPinning ? <Loader2 className="h-3 w-3 animate-spin" /> : "Confirm Pin"}
                </button>
              </div>
            </motion.div>
          )}
        </div>
      )}
    </motion.div>
  );
}

// ─── Status Card ─────────────────────────────────────────────────────────────

function StatusCard({ props }: { props: Record<string, unknown> }) {
  const bySeverity = props.bySeverity as Record<string, number>;
  const byStatus = props.byStatus as Record<string, number>;
  const total = Number(props.total ?? 0);
  const totalOccurrences = Number(props.totalOccurrences ?? 0);

  const severityConfig: Record<string, { color: string; icon: React.ReactNode }> = {
    critical: { color: "text-rose-600 bg-rose-50 border-rose-200", icon: <Siren className="h-3.5 w-3.5" /> },
    high: { color: "text-amber-600 bg-amber-50 border-amber-200", icon: <AlertTriangle className="h-3.5 w-3.5" /> },
    medium: { color: "text-emerald-600 bg-emerald-50 border-emerald-200", icon: <Shield className="h-3.5 w-3.5" /> },
    low: { color: "text-slate-500 bg-slate-50 border-slate-200", icon: <Activity className="h-3.5 w-3.5" /> }
  };

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      className="w-full rounded-xl border border-slate-200/60 bg-white p-4 shadow-sm"
    >
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <Shield className="h-4 w-4 text-emerald-600" />
          <span className="text-xs font-bold uppercase tracking-wider text-emerald-700">Incident Status</span>
        </div>
        <span className="text-[10px] text-slate-400">{total} incidents • {totalOccurrences.toLocaleString()} events</span>
      </div>

      <div className="grid grid-cols-4 gap-2">
        {Object.entries(bySeverity).map(([sev, count]) => {
          const config = severityConfig[sev] ?? severityConfig.low!;
          return (
            <div key={sev} className={`flex flex-col items-center rounded-lg border p-3 ${config.color}`}>
              {config.icon}
              <span className="mt-1.5 text-lg font-bold">{count}</span>
              <span className="text-[10px] font-semibold uppercase tracking-wider">{sev}</span>
            </div>
          );
        })}
      </div>

      <div className="mt-3 flex flex-wrap gap-1.5">
        {Object.entries(byStatus).map(([status, count]) => (
          <span key={status} className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-1 text-[10px] font-semibold text-slate-600">
            {status}: {count}
          </span>
        ))}
      </div>
    </motion.div>
  );
}

// ─── Source Health Card ──────────────────────────────────────────────────────

function SourceHealthCard({ props }: { props: Record<string, unknown> }) {
  const sources = (props.sources as Array<{ name: string; healthy: boolean; latencyMs: number; message?: string }>) ?? [];

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      className="w-full rounded-xl border border-slate-200/60 bg-white p-4 shadow-sm"
    >
      <div className="flex items-center gap-2 mb-3">
        <Activity className="h-4 w-4 text-emerald-600" />
        <span className="text-xs font-bold uppercase tracking-wider text-emerald-700">Source Health</span>
      </div>

      <div className="space-y-2">
        {sources.map((source) => (
          <div key={source.name} className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50/40 px-3 py-2.5">
            <div className="flex items-center gap-2.5">
              {source.healthy ? (
                <CheckCircle2 className="h-4 w-4 text-emerald-500" />
              ) : (
                <XCircle className="h-4 w-4 text-rose-500" />
              )}
              <span className="text-sm font-medium text-slate-700">{source.name}</span>
            </div>
            <div className="flex items-center gap-2">
              <span className={`text-xs font-mono ${source.healthy ? "text-emerald-600" : "text-rose-600"}`}>
                {source.latencyMs}ms
              </span>
              <span className={`inline-block h-2 w-2 rounded-full ${source.healthy ? "bg-emerald-400" : "bg-rose-400"}`} />
            </div>
          </div>
        ))}
      </div>
    </motion.div>
  );
}

// ─── RCA Card ────────────────────────────────────────────────────────────────

function RcaCard({ props }: { props: Record<string, unknown> }) {
  const title = String(props.title ?? "");
  const severity = String(props.severity ?? "");
  const confidence = Number(props.confidence ?? 0);
  const markdown = String(props.markdown ?? "");
  const [expanded, setExpanded] = useState(false);

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      className="w-full rounded-xl border border-violet-200/60 bg-gradient-to-br from-white to-violet-50/20 p-5 shadow-sm"
    >
      <div className="flex items-center gap-2 mb-3">
        <BrainCircuit className="h-4 w-4 text-violet-600" />
        <span className="text-xs font-bold uppercase tracking-wider text-violet-700">Root Cause Analysis</span>
        <span className="ml-auto text-[10px] font-semibold text-violet-500">{confidence}% confidence</span>
      </div>

      <h4 className="text-sm font-semibold text-slate-800">{title}</h4>
      <Badge variant={severity as any}>{severity}</Badge>

      <div className={`mt-3 ${expanded ? "" : "max-h-[200px] overflow-hidden relative"}`}>
        <div className="prose prose-sm max-w-none prose-headings:text-slate-800 prose-p:text-slate-600 prose-strong:text-slate-800 text-xs">
          <ReactMarkdown>{markdown}</ReactMarkdown>
        </div>
        {!expanded && (
          <div className="absolute bottom-0 left-0 right-0 h-16 bg-gradient-to-t from-white to-transparent" />
        )}
      </div>

      <button
        onClick={() => setExpanded(!expanded)}
        className="mt-2 flex items-center gap-1 text-xs font-semibold text-violet-600 hover:text-violet-800 transition"
      >
        <ChevronRight className={`h-3 w-3 transition-transform ${expanded ? "rotate-90" : ""}`} />
        {expanded ? "Collapse" : "Read full analysis"}
      </button>
    </motion.div>
  );
}

// ─── Revert Commit Card (Proactive Remediation) ──────────────────────────────

function RevertCommitCard({ props }: { props: Record<string, unknown> }) {
  const [executing, setExecuting] = useState(false);
  const [result, setResult] = useState<{
    prNumber: number;
    branch: string;
    url: string;
    message: string;
  } | null>(null);

  const sha = String(props.sha ?? "");
  const commitMessage = String(props.commitMessage ?? "");
  const author = String(props.author ?? "");
  const repo = String(props.repo ?? "");
  const riskScore = Number(props.riskScore ?? 0);
  const incidentId = String(props.incidentId ?? "");
  const incidentTitle = String(props.incidentTitle ?? "");
  const severity = String(props.severity ?? "high");
  const service = String(props.service ?? "");
  const alertSource = String(props.alertSource ?? "");
  const alertTitle = String(props.alertTitle ?? "");
  const confidencePercent = Number(props.confidencePercent ?? 0);

  async function handleRevert() {
    setExecuting(true);
    try {
      const response = await api.revertCommit({
        sha,
        repo,
        incidentId,
        author
      });
      setResult({
        prNumber: response.revert.prNumber,
        branch: response.revert.branch,
        url: response.revert.url,
        message: response.message
      });
      toast.success("Commit reverted successfully!");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to revert commit");
    } finally {
      setExecuting(false);
    }
  }

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.95, y: 8 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      transition={{ duration: 0.35, type: "spring", bounce: 0.2 }}
      className="w-full rounded-xl border-2 border-amber-300/60 bg-gradient-to-br from-white via-amber-50/20 to-rose-50/20 p-5 shadow-md"
    >
      {/* Header */}
      <div className="flex items-center gap-2 mb-3">
        <div className="flex h-6 w-6 items-center justify-center rounded-md bg-amber-100 text-amber-700">
          <AlertTriangle className="h-3.5 w-3.5" />
        </div>
        <span className="text-xs font-bold uppercase tracking-wider text-amber-700">Proactive Remediation</span>
        <span className="ml-auto inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
          {confidencePercent}% confidence
        </span>
      </div>

      {/* Incident context */}
      <h4 className="text-base font-semibold text-slate-800">{incidentTitle}</h4>
      <div className="mt-2 flex flex-wrap gap-1.5">
        <Badge variant={severity as any}>{severity}</Badge>
        <span className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-1 text-[10px] font-semibold text-slate-600">
          {service}
        </span>
        <span className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-1 text-[10px] font-semibold text-slate-600">
          {alertSource}: {alertTitle}
        </span>
      </div>

      {/* Suspect commit */}
      <div className="mt-3 rounded-lg border border-slate-200/60 bg-white p-3">
        <div className="flex items-center gap-2 text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
          <GitPullRequestDraft className="h-3.5 w-3.5 text-rose-500" />
          Suspected Bad Deploy
        </div>
        <div className="space-y-1 text-xs text-slate-600">
          <div className="flex items-center gap-2">
            <code className="rounded bg-rose-50 px-1.5 py-0.5 text-[11px] font-mono text-rose-700">{sha.slice(0, 7)}</code>
            <span className="truncate">{commitMessage}</span>
          </div>
          <div className="flex items-center gap-3 text-[11px] text-slate-500">
            <span>by <strong className="text-slate-700">{author}</strong></span>
            <span>in <code className="text-slate-500">{repo}</code></span>
            <span className="ml-auto font-bold text-rose-600">Risk: {Math.round(riskScore * 100)}%</span>
          </div>
        </div>
      </div>

      {/* Action */}
      {result ? (
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ type: "spring", bounce: 0.3 }}
          className="mt-4 rounded-lg border border-emerald-200/60 bg-emerald-50/60 p-3"
        >
          <div className="flex items-center gap-2 text-sm font-semibold text-emerald-800">
            <CheckCircle2 className="h-4 w-4" />
            Auto-Revert Successful
          </div>
          <div className="mt-2 space-y-1 text-xs text-slate-600">
            <div className="flex items-center gap-2">
              <GitPullRequestDraft className="h-3 w-3 text-emerald-600" />
              <span>PR <strong>#{result.prNumber}</strong> created on <code className="rounded bg-emerald-100 px-1 py-0.5 text-emerald-800 font-mono text-[10px]">{result.branch}</code></span>
            </div>
            <p className="text-slate-500">{result.message}</p>
          </div>
          {result.url && (
            <a
              href={result.url}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-violet-500 to-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-violet-200/40 transition hover:from-violet-600 hover:to-indigo-700 hover:shadow-violet-300/50"
            >
              <GitPullRequestDraft className="h-4 w-4" />
              View Pull Request #{result.prNumber}
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          )}
        </motion.div>
      ) : (
        <button
          onClick={handleRevert}
          disabled={executing}
          className="mt-4 flex w-full items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-amber-600 to-rose-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:from-amber-700 hover:to-rose-700 disabled:opacity-60"
        >
          {executing ? (
            <>
              <motion.div
                animate={{ rotate: 360 }}
                transition={{ duration: 1, repeat: Infinity, ease: "linear" }}
              >
                <Loader2 className="h-4 w-4" />
              </motion.div>
              <span>Creating revert PR on GitHub...</span>
            </>
          ) : (
            <><Undo2 className="h-4 w-4" /> Auto-Revert Commit {sha.slice(0, 7)}</>
          )}
        </button>
      )}
    </motion.div>
  );
}

// ─── Kubernetes Pod Status Card ──────────────────────────────────────────────

function K8sPodStatusCard({ props }: { props: Record<string, unknown> }) {
  const pods = (props.pods as Array<{ name: string; namespace: string; status: string; restarts: number; createdAt: string }>) ?? [];
  const [executingMap, setExecutingMap] = useState<Record<string, boolean>>({});

  async function handleRestart(name: string, namespace: string) {
    setExecutingMap((prev) => ({ ...prev, [name]: true }));
    try {
      await api.restartPod(name, namespace);
      toast.success(`Pod ${name} restart initiated!`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to restart pod");
    } finally {
      setExecutingMap((prev) => ({ ...prev, [name]: false }));
    }
  }

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      className="w-full rounded-xl border border-sky-200/60 bg-white p-4 shadow-sm"
    >
      <div className="flex items-center gap-2 mb-3">
        <Activity className="h-4 w-4 text-sky-600" />
        <span className="text-xs font-bold uppercase tracking-wider text-sky-700">Kubernetes Pods</span>
      </div>

      <div className="space-y-2">
        {pods.map((pod) => (
          <div key={pod.name} className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50/40 px-3 py-2.5">
            <div className="flex flex-col gap-0.5">
              <span className="text-sm font-medium text-slate-700 truncate max-w-[200px]">{pod.name}</span>
              <div className="flex items-center gap-2 text-[10px] text-slate-500 font-mono">
                <span>{pod.namespace}</span>
                <span>•</span>
                <span className={pod.status === "Running" ? "text-emerald-600 font-bold" : "text-rose-600 font-bold"}>
                  {pod.status}
                </span>
                <span>•</span>
                <span className={pod.restarts > 0 ? "text-amber-600" : ""}>{pod.restarts} restarts</span>
              </div>
            </div>
            
            <button
              onClick={() => handleRestart(pod.name, pod.namespace)}
              disabled={executingMap[pod.name]}
              className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50 disabled:opacity-50"
            >
              {executingMap[pod.name] ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-slate-500" />
              ) : (
                <Undo2 className="h-3.5 w-3.5 text-sky-600" />
              )}
              Restart
            </button>
          </div>
        ))}
      </div>
    </motion.div>
  );
}

// ─── Linear Ticket Card ──────────────────────────────────────────────────────

function LinearTicketCard({ props }: { props: Record<string, unknown> }) {
  const [executing, setExecuting] = useState(false);
  const [result, setResult] = useState<{ id: string; url: string; identifier: string } | null>(null);

  const incidentId = String(props.incidentId ?? "");
  const title = String(props.title ?? "");
  const description = String(props.description ?? "");
  const service = String(props.service ?? "");
  const severity = String(props.severity ?? "high");

  async function handleCreateTicket() {
    setExecuting(true);
    try {
      const response = await api.createLinearTicket(title, description);
      setResult(response.ticket);
      toast.success(`Ticket ${response.ticket.identifier} created in Linear!`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to create Linear ticket");
    } finally {
      setExecuting(false);
    }
  }

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      className="w-full rounded-xl border border-indigo-200/60 bg-gradient-to-br from-white to-indigo-50/30 p-5 shadow-sm"
    >
      <div className="flex items-center gap-2 mb-3">
        <div className="flex h-5 w-5 items-center justify-center rounded-md bg-indigo-600 text-white">
          <Activity className="h-3 w-3" />
        </div>
        <span className="text-xs font-bold uppercase tracking-wider text-indigo-700">Linear Ticket Draft</span>
      </div>

      <div className="mt-3 rounded-lg border border-slate-200/60 bg-white p-3 space-y-2">
        <div className="text-sm font-semibold text-slate-800">{title}</div>
        <div className="flex flex-wrap gap-2">
          <Badge variant={severity as any}>{severity}</Badge>
          <span className="inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
            {service}
          </span>
        </div>
        
        <div className="mt-3 text-xs text-slate-600 whitespace-pre-wrap rounded bg-slate-50 p-2 font-mono">
          {description.length > 250 ? description.substring(0, 250) + "..." : description}
        </div>
      </div>

      {result ? (
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          className="mt-4 rounded-lg border border-emerald-200/60 bg-emerald-50/60 p-3"
        >
          <div className="flex items-center gap-2 text-sm font-semibold text-emerald-800">
            <CheckCircle2 className="h-4 w-4" />
            Ticket Created Successfully
          </div>
          <div className="mt-2 text-xs text-slate-600">
            Linear issue <strong>{result.identifier}</strong> is now tracking this incident.
          </div>
          <a
            href={result.url}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow transition hover:bg-indigo-700"
          >
            Open in Linear
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </motion.div>
      ) : (
        <button
          onClick={handleCreateTicket}
          disabled={executing}
          className="mt-4 flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 disabled:opacity-60"
        >
          {executing ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Creating ticket in Linear...</span>
            </>
          ) : (
            <>Create Linear Ticket</>
          )}
        </button>
      )}
    </motion.div>
  );
}

// ─── Sentry Trace Card ───────────────────────────────────────────────────────

function SentryTraceCard({ props }: { props: Record<string, unknown> }) {
  const issue = props.issue as any;
  const [selectedFrameIndex, setSelectedFrameIndex] = useState<number>(() => {
    const frames = issue?.stacktrace || [];
    const firstInApp = frames.findIndex((f: any) => f.inApp);
    return firstInApp !== -1 ? firstInApp : 0;
  });

  if (!issue) return null;
  const frames = issue.stacktrace || [];
  const activeFrame = frames[selectedFrameIndex];

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      className="w-full rounded-xl border border-rose-200/60 bg-gradient-to-br from-white via-rose-50/10 to-red-50/10 p-5 shadow-sm"
    >
      {/* Header */}
      <div className="flex items-center gap-2 mb-3">
        <div className="flex h-5 w-5 items-center justify-center rounded bg-rose-600 text-white font-bold text-[10px]">
          S
        </div>
        <span className="text-xs font-bold uppercase tracking-wider text-rose-700">Sentry Deep Context</span>
        <span className="ml-auto inline-flex items-center gap-1 rounded-full bg-rose-50 border border-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-800">
          {issue.count} events • {issue.userCount} users
        </span>
      </div>

      {/* Title & Level */}
      <div className="space-y-1">
        <div className="text-sm font-bold text-slate-800 break-all">{issue.title}</div>
        <div className="flex items-center gap-2">
          <Badge variant="critical">{issue.level.toUpperCase()}</Badge>
          <span className="text-[11px] text-slate-500 font-mono">Project: <strong className="text-slate-700">{issue.project}</strong></span>
        </div>
      </div>

      {/* Frame Selector */}
      <div className="mt-4">
        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1.5">Stack Trace Frames</span>
        <div className="max-h-[140px] overflow-y-auto rounded-lg border border-slate-100 bg-slate-50/50 p-1 space-y-1">
          {frames.map((frame: any, idx: number) => (
            <button
              key={idx}
              onClick={() => setSelectedFrameIndex(idx)}
              className={`w-full text-left rounded-md px-2.5 py-1.5 transition flex flex-col gap-0.5 text-xs ${
                idx === selectedFrameIndex
                  ? "bg-slate-800 text-white font-medium shadow-sm"
                  : "hover:bg-slate-100/80 text-slate-600"
              }`}
            >
              <div className="flex items-center justify-between w-full">
                <span className="font-mono truncate max-w-[280px]">{frame.filename}</span>
                {frame.inApp && (
                  <span className={`text-[9px] font-semibold px-1 rounded ${idx === selectedFrameIndex ? "bg-emerald-500/20 text-emerald-300" : "bg-emerald-50 text-emerald-700"}`}>
                    in-app
                  </span>
                )}
              </div>
              <div className={`text-[10px] font-mono ${idx === selectedFrameIndex ? "text-slate-300" : "text-slate-400"}`}>
                at {frame.functionName}() line {frame.lineNumber}
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Active Code Snippet View */}
      {activeFrame && (
        <div className="mt-4">
          <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
            <span>Code Context</span>
            <span className="font-mono text-slate-500">{activeFrame.filename}:{activeFrame.lineNumber}</span>
          </div>
          <div className="rounded-lg border border-slate-900 bg-slate-950 p-4 font-mono text-[11px] text-slate-300 overflow-x-auto shadow-inner">
            <div className="space-y-0.5 text-left">
              {/* Pre context */}
              {activeFrame.preContext.map((line: string, i: number) => {
                const lineNum = activeFrame.lineNumber - activeFrame.preContext.length + i;
                return (
                  <div key={i} className="flex opacity-50">
                    <span className="w-8 shrink-0 text-slate-600 select-none text-right pr-2.5">{lineNum}</span>
                    <span className="whitespace-pre">{line}</span>
                  </div>
                );
              })}
              
              {/* Context line (Error line) */}
              <div className="flex bg-red-950/70 text-red-200 border-l-2 border-red-500 -mx-4 px-4 py-0.5">
                <span className="w-8 shrink-0 text-red-400 select-none font-bold text-right pr-2.5">{activeFrame.lineNumber}</span>
                <span className="whitespace-pre font-bold">{activeFrame.contextLine}</span>
              </div>

              {/* Post context */}
              {activeFrame.postContext.map((line: string, i: number) => {
                const lineNum = activeFrame.lineNumber + 1 + i;
                return (
                  <div key={i} className="flex opacity-50">
                    <span className="w-8 shrink-0 text-slate-600 select-none text-right pr-2.5">{lineNum}</span>
                    <span className="whitespace-pre">{line}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* View on Sentry Button */}
      <a
        href={issue.permalink}
        target="_blank"
        rel="noopener noreferrer"
        className="mt-4 flex w-full items-center justify-center gap-2 rounded-lg bg-slate-800 text-white px-4 py-2.5 text-xs font-semibold hover:bg-slate-900 transition shadow-sm"
      >
        <span>View Issue on Sentry</span>
        <ExternalLink className="h-3.5 w-3.5" />
      </a>
    </motion.div>
  );
}

// ─── Pinecone Memory Card ────────────────────────────────────────────────────

function PineconeMemoryCard({ props }: { props: Record<string, unknown> }) {
  const result = props.result as any;
  if (!result || !result.matches || result.matches.length === 0) return null;

  const matches = result.matches || [];

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      className="w-full rounded-xl border border-teal-200/60 bg-gradient-to-br from-white via-teal-50/10 to-emerald-50/10 p-5 shadow-sm"
    >
      {/* Header */}
      <div className="flex items-center gap-2 mb-3">
        <div className="flex h-5 w-5 items-center justify-center rounded bg-teal-600 text-white">
          <BrainCircuit className="h-3.5 w-3.5" />
        </div>
        <span className="text-xs font-bold uppercase tracking-wider text-teal-700">Pinecone Corporate Memory</span>
        <span className="ml-auto text-[10px] text-slate-400 font-mono">Index: incident-embeddings</span>
      </div>

      <div className="space-y-4">
        {matches.map((match: any, index: number) => (
          <div
            key={match.id}
            className={`border-slate-100 bg-white rounded-lg border p-4 shadow-sm relative overflow-hidden text-left ${
              index > 0 ? "opacity-75" : ""
            }`}
          >
            {/* Top row with Similarity Score and Date */}
            <div className="flex items-center justify-between mb-2">
              <span className="inline-flex items-center gap-1 rounded-full bg-teal-50 border border-teal-100 px-2 py-0.5 text-[10px] font-bold text-teal-800">
                {Math.round(match.score * 1000) / 10}% match
              </span>
              <span className="text-[10px] text-slate-400 font-medium">
                {new Date(match.timestamp).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}
              </span>
            </div>

            {/* Matched Incident Title */}
            <h4 className="text-sm font-bold text-slate-800">{match.title}</h4>

            {/* Incident Description */}
            <p className="mt-2 text-xs text-slate-500 leading-relaxed">
              {match.description}
            </p>

            {/* Matched Resolution - Elevated visual box */}
            <div className="mt-3.5 rounded-lg border border-teal-100 bg-teal-50/30 p-3">
              <div className="text-[10px] font-bold uppercase tracking-wider text-teal-800 mb-1.5 flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-teal-600" />
                Proven Resolution Step
              </div>
              <p className="text-xs text-slate-700 whitespace-pre-wrap leading-relaxed font-sans">
                {match.resolution}
              </p>
            </div>

            {/* Tags list */}
            <div className="mt-3 flex flex-wrap gap-1">
              {match.tags.map((tag: string) => (
                <span key={tag} className="inline-flex items-center rounded-full bg-slate-50 border border-slate-100 px-2 py-0.5 text-[9px] font-semibold text-slate-500">
                  #{tag}
                </span>
              ))}
            </div>

            {/* Action Links to past context */}
            <div className="mt-3.5 pt-3 border-t border-slate-100 flex items-center gap-4 text-[10.5px] font-semibold text-teal-700">
              <a
                href={match.issueUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-1 hover:text-teal-900 transition"
              >
                <span>View Linear #{match.id.split('-').pop()?.toUpperCase()}</span>
                <ArrowUpRight className="h-3 w-3" />
              </a>
              <a
                href={match.sentryUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-1 hover:text-teal-900 transition border-l border-slate-200 pl-4"
              >
                <span>View Sentry Archive</span>
                <ArrowUpRight className="h-3 w-3" />
              </a>
            </div>
          </div>
        ))}
      </div>
    </motion.div>
  );
}
