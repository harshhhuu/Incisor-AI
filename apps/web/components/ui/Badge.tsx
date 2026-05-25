import { cn } from "@incisor/ui";

const tone = {
  critical: "border-rose-400/30 bg-rose-500/15 text-rose-200",
  high: "border-amber-400/30 bg-amber-500/15 text-amber-200",
  medium: "border-cyan-400/30 bg-cyan-500/15 text-cyan-200",
  low: "border-slate-400/30 bg-slate-500/15 text-slate-200",
  success: "border-emerald-400/30 bg-emerald-500/15 text-emerald-200"
};

export function Badge({ children, variant = "low" }: { children: React.ReactNode; variant?: keyof typeof tone }) {
  return <span className={cn("inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-medium", tone[variant])}>{children}</span>;
}
