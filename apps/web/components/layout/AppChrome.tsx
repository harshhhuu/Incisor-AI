"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Database, LayoutDashboard, Sparkles } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";

const nav = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/chat", label: "Agent", icon: Sparkles },
  { href: "/sql", label: "SQL", icon: Database },
];

export function AppChrome({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const status = useQuery({
    queryKey: ["connection"],
    queryFn: api.connection,
    refetchInterval: 30000,
  });
  return (
    <>
      <div className="grid-fade pointer-events-none absolute inset-0 opacity-50" />
      <header className="relative border-b border-slate-200/80 bg-white/80">
        <div className="shell flex flex-wrap items-center justify-between gap-y-2 pt-3 sm:py-0">
          <Link
            href="/"
            className="flex items-center gap-2.5 text-[22px] font-bold tracking-tight text-slate-900"
          >
            <svg
              aria-hidden="true"
              className="h-9 w-9"
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 40 40"
            >
              <path fill="#005946" d="M9 2H39L30 11H26L25 15L11 23L14 11H1Z" />
              <path
                fill="#00A879"
                d="M31 38H1L10 29H14L15 25L29 17L26 29H39Z"
              />
            </svg>
            <span className="tracking-[-0.055em]">
              Incisor<span className="text-emerald-700">AI</span>
            </span>
          </Link>
          <nav className="order-last flex w-full justify-between gap-2 sm:order-none sm:w-auto sm:gap-6">
            {nav.map(({ href, label, icon: Icon }) => (
              <Link
                key={href}
                href={href}
                aria-current={
                  href === pathname ||
                  (href === "/" && pathname.startsWith("/incidents/"))
                    ? "page"
                    : undefined
                }
                className="flex items-center gap-2 border-b-[3px] border-transparent px-2 py-3 text-sm font-medium text-slate-600 hover:text-emerald-700 aria-[current=page]:border-emerald-600 aria-[current=page]:text-emerald-700 sm:py-6"
              >
                <Icon size={17} />
                {label}
              </Link>
            ))}
          </nav>
          <div
            role="status"
            className="flex items-center gap-2 text-xs font-medium text-slate-600"
          >
            <span
              className={
                status.isError
                  ? "status-dot bg-rose-500"
                  : status.data
                    ? "status-dot bg-emerald-500"
                    : "status-dot bg-slate-400"
              }
            />
            {status.isError
              ? "API offline"
              : status.data?.local
                ? "Local preview"
                : status.data
                  ? "API connected"
                  : "Connecting…"}
          </div>
        </div>
      </header>
      <main className="shell relative py-6 sm:py-9">{children}</main>
    </>
  );
}
