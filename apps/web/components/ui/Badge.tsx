import { cn } from "@incisor/ui";

const tone = {
  critical: "border-rose-300 bg-rose-50 text-rose-700",
  high: "border-amber-300 bg-amber-50 text-amber-700",
  medium: "border-cyan-300 bg-cyan-50 text-cyan-700",
  low: "border-slate-300 bg-slate-50 text-slate-600",
  success: "border-emerald-300 bg-emerald-50 text-emerald-700"
};

export function Badge({ children, variant = "low" }: { children: React.ReactNode; variant?: keyof typeof tone }) {
  return <span className={cn("inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-medium", tone[variant])}>{children}</span>;
}
