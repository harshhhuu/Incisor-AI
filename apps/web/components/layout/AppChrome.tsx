"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Activity, Database, LayoutDashboard, MessageCircle, Sparkles } from "lucide-react";
import { cn } from "@incisor/ui";

const nav = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/chat", label: "Agent", icon: MessageCircle },
  { href: "/sql", label: "SQL", icon: Database }
];

export function AppChrome({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  return (
    <main className="relative min-h-screen overflow-hidden">
      <div className="grid-fade pointer-events-none absolute inset-0 opacity-70" />
      <div className="pointer-events-none absolute left-1/2 top-0 h-px w-[72rem] -translate-x-1/2 bg-gradient-to-r from-transparent via-accent/70 to-transparent" />
      <div className="relative mx-auto flex min-h-screen w-full max-w-7xl gap-5 px-4 py-4 md:px-6">
        <aside className="glass sticky top-4 hidden h-[calc(100vh-2rem)] w-64 shrink-0 rounded-lg p-4 lg:block">
          <Link href="/" className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-md bg-accent/20 text-emerald-700 shadow-glow">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <div className="text-lg font-semibold tracking-tight text-slate-800">IncisorAI</div>
              <div className="text-xs text-slate-500">Incident command mesh</div>
            </div>
          </Link>
          <nav className="mt-8 space-y-2">
            {nav.map((item) => {
              const Icon = item.icon;
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    "flex items-center gap-3 rounded-md px-3 py-2 text-sm text-slate-600 transition hover:bg-black/[0.04] hover:text-slate-900",
                    active && "bg-accent/15 text-emerald-800 font-medium shadow-glow"
                  )}
                >
                  <Icon className="h-4 w-4" />
                  {item.label}
                </Link>
              );
            })}
          </nav>
          <div className="absolute bottom-4 left-4 right-4 rounded-lg border border-accent/30 bg-accent/10 p-3">
            <div className="flex items-center gap-2 text-sm font-medium text-emerald-700">
              <Activity className="h-4 w-4" />
              Coral online
            </div>
            <p className="mt-1 text-xs leading-5 text-slate-500">Cross-source joins are cached and guarded for safe incident exploration.</p>
          </div>
        </aside>
        <section className="w-full py-2 lg:py-4">{children}</section>
      </div>
    </main>
  );
}
