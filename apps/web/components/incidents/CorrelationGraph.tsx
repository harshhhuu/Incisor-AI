"use client";

import { useRef, useMemo, useLayoutEffect, useState, useCallback, forwardRef } from "react";
import { motion } from "framer-motion";
import { AlertTriangle, GitCommit, MessageSquareText, RadioTower, TrendingUp } from "lucide-react";
import type { CorrelationData } from "@incisor/types";
import { Panel } from "@/components/ui/Panel";

export function CorrelationGraph({ data }: { data: CorrelationData }) {
  const sources = useMemo(
    () => [
      {
        id: "github",
        label: "GitHub",
        icon: GitCommit,
        count: data.commits.length,
        color: "text-slate-600 bg-slate-100 border-slate-200",
      },
      {
        id: "sentry",
        label: "Sentry",
        icon: AlertTriangle,
        count: data.alerts.filter((a) => a.source === "Sentry").length,
        color: "text-rose-600 bg-rose-50 border-rose-200",
      },
      {
        id: "pagerduty",
        label: "PagerDuty",
        icon: RadioTower,
        count: data.alerts.filter((a) => a.source === "PagerDuty").length,
        color: "text-emerald-600 bg-emerald-50 border-emerald-200",
      },
      {
        id: "datadog",
        label: "Datadog",
        icon: TrendingUp,
        count: data.metrics.length,
        color: "text-violet-600 bg-violet-50 border-violet-200",
      },
      {
        id: "slack",
        label: "Slack",
        icon: MessageSquareText,
        count: data.slack.length,
        color: "text-amber-600 bg-amber-50 border-amber-200",
      },
    ],
    [data],
  );

  const containerRef = useRef<HTMLDivElement>(null);
  const centerRef = useRef<HTMLDivElement>(null);
  const nodeRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const [lines, setLines] = useState<{ id: string; d: string; side: "left" | "right" }[]>([]);

  const computeLines = useCallback(() => {
    const container = containerRef.current;
    const center = centerRef.current;
    if (!container || !center) return;

    const cRect = container.getBoundingClientRect();
    const hubRect = center.getBoundingClientRect();
    const hubCx = hubRect.left + hubRect.width / 2 - cRect.left;
    const hubCy = hubRect.top + hubRect.height / 2 - cRect.top;

    const newLines: { id: string; d: string; side: "left" | "right" }[] = [];

    sources.forEach((source, i) => {
      const el = nodeRefs.current[source.id];
      if (!el) return;
      const nRect = el.getBoundingClientRect();
      const side: "left" | "right" = i < 3 ? "left" : "right";
      // Connect from the inner edge of the icon box to center
      const nx = side === "left" ? nRect.right - cRect.left : nRect.left - cRect.left;
      const ny = nRect.top + nRect.height / 2 - cRect.top;

      // Cubic bezier control points — pull 40% toward center horizontally
      const cpx1 = nx + (hubCx - nx) * 0.4;
      const cpx2 = hubCx - (hubCx - nx) * 0.3;

      newLines.push({
        id: source.id,
        d: `M ${nx},${ny} C ${cpx1},${ny} ${cpx2},${hubCy} ${hubCx},${hubCy}`,
        side,
      });
    });

    setLines(newLines);
  }, [sources]);

  useLayoutEffect(() => {
    // Compute after initial render
    const frame = requestAnimationFrame(computeLines);

    // Recompute on resize
    const observer = new ResizeObserver(computeLines);
    if (containerRef.current) observer.observe(containerRef.current);

    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [computeLines]);

  return (
    <Panel className="relative flex min-h-[300px] items-center justify-center overflow-hidden py-12">
      {/* Background radial glow */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,_var(--tw-gradient-stops))] from-emerald-100/50 via-transparent to-transparent opacity-60" />

      <div
        ref={containerRef}
        className="relative mx-auto flex w-full max-w-3xl items-center justify-between sm:px-8"
      >
        {/* Left side sources */}
        <div className="flex flex-col gap-6 z-10">
          {sources.slice(0, 3).map((source, i) => (
            <Node
              key={source.id}
              source={source}
              delay={i * 0.04}
              align="left"
              ref={(el) => {
                nodeRefs.current[source.id] = el;
              }}
            />
          ))}
        </div>

        {/* Center Node (Incident) */}
        <motion.div
          ref={centerRef}
          initial={{ scale: 0.8, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: "spring", bounce: 0.5 }}
          className="relative z-20 flex h-24 w-24 shrink-0 flex-col items-center justify-center rounded-full border-4 border-white bg-emerald-100 shadow-[0_0_40px_rgba(163,217,165,0.6)]"
        >
          <div className="text-2xl font-bold text-emerald-800">{data.incident.occurrences}</div>
          <div className="text-[10px] font-bold uppercase tracking-widest text-emerald-600">Events</div>

          {/* Pulsing ring */}
          <motion.div
            animate={{ scale: [1, 1.4, 1], opacity: [0.5, 0, 0.5] }}
            transition={{ duration: 2, repeat: 0, ease: "easeInOut" }}
            className="absolute inset-[-4px] rounded-full border-2 border-emerald-400"
          />
        </motion.div>

        {/* Right side sources */}
        <div className="flex flex-col gap-8 z-10">
          {sources.slice(3).map((source, i) => (
            <Node
              key={source.id}
              source={source}
              delay={i * 0.04}
              align="right"
              ref={(el) => {
                nodeRefs.current[source.id] = el;
              }}
            />
          ))}
        </div>

        {/* Animated connecting lines SVG */}
        <svg className="absolute inset-0 h-full w-full pointer-events-none" style={{ zIndex: 0 }}>
          <defs>
            <linearGradient id="line-gradient-left" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#94a3b8" stopOpacity="0.15" />
              <stop offset="100%" stopColor="#10b981" stopOpacity="0.6" />
            </linearGradient>
            <linearGradient id="line-gradient-right" x1="100%" y1="0%" x2="0%" y2="0%">
              <stop offset="0%" stopColor="#94a3b8" stopOpacity="0.15" />
              <stop offset="100%" stopColor="#10b981" stopOpacity="0.6" />
            </linearGradient>
          </defs>
          {lines.map((line, i) => (
            <motion.path
              key={line.id}
              initial={{ pathLength: 0, opacity: 0 }}
              animate={{ pathLength: 1, opacity: 1 }}
              transition={{ duration: 0.35, delay: i * 0.03, ease: "easeOut" }}
              d={line.d}
              stroke={`url(#line-gradient-${line.side})`}
              strokeWidth="2"
              fill="none"
              strokeDasharray="4 4"
            />
          ))}
        </svg>
      </div>
    </Panel>
  );
}

const Node = forwardRef<HTMLDivElement, { source: any; delay: number; align: "left" | "right" }>(function Node(
  { source, delay, align },
  ref,
) {
  const Icon = source.icon;
  const hasData = source.count > 0;

  return (
    <motion.div
      ref={ref}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.2, delay }}
      className={`relative flex flex-col items-center gap-1 sm:flex-row sm:gap-3 ${align === "right" ? "sm:flex-row-reverse" : ""}`}
    >
      <div
        className={`relative flex h-12 w-12 items-center justify-center rounded-xl border ${hasData ? source.color : "bg-white border-slate-200 text-slate-300"}`}
      >
        <Icon className="h-5 w-5" />
        {hasData && (
          <motion.div
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            transition={{ delay: delay + 0.1, type: "spring" }}
            className="absolute -right-2 -top-2 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-slate-800 px-1.5 text-[10px] font-bold text-white ring-2 ring-white"
          >
            {source.count}
          </motion.div>
        )}
      </div>
      <div className={`text-xs sm:text-sm font-medium ${hasData ? "text-slate-700" : "text-slate-400"}`}>
        {source.label}
      </div>
    </motion.div>
  );
});
