import { cn } from "@incisor/ui";

export function Panel({ className, children }: { className?: string; children: React.ReactNode }) {
  return <div className={cn("glass rounded-lg p-5", className)}>{children}</div>;
}
