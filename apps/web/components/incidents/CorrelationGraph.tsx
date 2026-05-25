"use client";

import { motion } from "framer-motion";
import { AlertTriangle, GitCommit, MessageSquareText, RadioTower, TrendingUp } from "lucide-react";
import type { CorrelationData } from "@incisor/types";
import { Panel } from "@/components/ui/Panel";

export function CorrelationGraph({ data }: { data: CorrelationData }) {
  const sources = [
    { id: "github", label: "GitHub", icon: GitCommit, count: data.commits.length, color: "text-slate-600 bg-slate-100 border-slate-200" },
    { id: "sentry", label: "Sentry", icon: AlertTriangle, count: data.alerts.filter(a => a.source === "Sentry").length, color: "text-rose-600 bg-rose-50 border-rose-200" },
    { id: "pagerduty", label: "PagerDuty", icon: RadioTower, count: data.alerts.filter(a => a.source === "PagerDuty").length, color: "text-emerald-600 bg-emerald-50 border-emerald-200" },
    { id: "datadog", label: "Datadog", icon: TrendingUp, count: data.metrics.length, color: "text-violet-600 bg-violet-50 border-violet-200" },
    { id: "slack", label: "Slack", icon: MessageSquareText, count: data.slack.length, color: "text-amber-600 bg-amber-50 border-amber-200" }
  ];

  return (
    <Panel className="relative flex min-h-[300px] items-center justify-center overflow-hidden py-12">
      {/* Background radial glow */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,_var(--tw-gradient-stops))] from-emerald-100/50 via-transparent to-transparent opacity-60" />

      <div className="relative mx-auto flex w-full max-w-3xl items-center justify-between px-8">
        
        {/* Left side sources */}
        <div className="flex flex-col gap-6 z-10">
          {sources.slice(0, 3).map((source, i) => (
            <Node key={source.id} source={source} delay={i * 0.15 + 0.5} align="left" />
          ))}
        </div>

        {/* Center Node (Incident) */}
        <motion.div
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
            transition={{ duration: 2, repeat: Infinity, ease: "easeInOut" }}
            className="absolute inset-[-4px] rounded-full border-2 border-emerald-400"
          />
        </motion.div>

        {/* Right side sources */}
        <div className="flex flex-col gap-8 z-10">
          {sources.slice(3).map((source, i) => (
            <Node key={source.id} source={source} delay={i * 0.15 + 0.9} align="right" />
          ))}
        </div>
        
        {/* Animated connecting lines SVG */}
        <svg className="absolute inset-0 h-full w-full pointer-events-none" style={{ zIndex: 0 }}>
           <defs>
              <linearGradient id="line-gradient-left" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#94a3b8" stopOpacity="0.1" />
                <stop offset="100%" stopColor="#10b981" stopOpacity="0.6" />
              </linearGradient>
              <linearGradient id="line-gradient-right" x1="100%" y1="0%" x2="0%" y2="0%">
                <stop offset="0%" stopColor="#94a3b8" stopOpacity="0.1" />
                <stop offset="100%" stopColor="#10b981" stopOpacity="0.6" />
              </linearGradient>
           </defs>
           <motion.path
             initial={{ pathLength: 0, opacity: 0 }}
             animate={{ pathLength: 1, opacity: 1 }}
             transition={{ duration: 1.5, delay: 0.6, ease: "easeOut" }}
             d="M 120,60 C 250,60 300,150 400,150"
             stroke="url(#line-gradient-left)"
             strokeWidth="2"
             fill="none"
             strokeDasharray="4 4"
           />
           <motion.path
             initial={{ pathLength: 0, opacity: 0 }}
             animate={{ pathLength: 1, opacity: 1 }}
             transition={{ duration: 1.5, delay: 0.75, ease: "easeOut" }}
             d="M 120,150 L 400,150"
             stroke="url(#line-gradient-left)"
             strokeWidth="2"
             fill="none"
             strokeDasharray="4 4"
           />
           <motion.path
             initial={{ pathLength: 0, opacity: 0 }}
             animate={{ pathLength: 1, opacity: 1 }}
             transition={{ duration: 1.5, delay: 0.9, ease: "easeOut" }}
             d="M 120,240 C 250,240 300,150 400,150"
             stroke="url(#line-gradient-left)"
             strokeWidth="2"
             fill="none"
             strokeDasharray="4 4"
           />
           <motion.path
             initial={{ pathLength: 0, opacity: 0 }}
             animate={{ pathLength: 1, opacity: 1 }}
             transition={{ duration: 1.5, delay: 1.05, ease: "easeOut" }}
             d="M 640,100 C 500,100 480,150 400,150"
             stroke="url(#line-gradient-right)"
             strokeWidth="2"
             fill="none"
             strokeDasharray="4 4"
           />
           <motion.path
             initial={{ pathLength: 0, opacity: 0 }}
             animate={{ pathLength: 1, opacity: 1 }}
             transition={{ duration: 1.5, delay: 1.2, ease: "easeOut" }}
             d="M 640,200 C 500,200 480,150 400,150"
             stroke="url(#line-gradient-right)"
             strokeWidth="2"
             fill="none"
             strokeDasharray="4 4"
           />
        </svg>
      </div>
    </Panel>
  );
}

function Node({ source, delay, align }: { source: any; delay: number; align: "left" | "right" }) {
  const Icon = source.icon;
  const hasData = source.count > 0;
  
  return (
    <motion.div
      initial={{ opacity: 0, x: align === "left" ? -20 : 20 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.5, delay }}
      className={`relative flex items-center gap-3 \${align === "right" ? "flex-row-reverse" : ""}`}
    >
      <div className={`relative flex h-12 w-12 items-center justify-center rounded-xl border \${hasData ? source.color : "bg-white border-slate-200 text-slate-300"}`}>
        <Icon className="h-5 w-5" />
        {hasData && (
          <motion.div 
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            transition={{ delay: delay + 0.3, type: "spring" }}
            className="absolute -right-2 -top-2 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-slate-800 px-1.5 text-[10px] font-bold text-white ring-2 ring-white"
          >
            {source.count}
          </motion.div>
        )}
      </div>
      <div className={`text-sm font-medium \${hasData ? "text-slate-700" : "text-slate-400"}`}>
        {source.label}
      </div>
    </motion.div>
  );
}
