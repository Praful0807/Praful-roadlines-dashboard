import type { ReactNode } from "react";
import { Button } from "./ui";

export type Status = "loading" | "empty" | "error" | "ready";

export function StateView({ status, emptyText = "No records for these filters.", onRetry, children }: { status: Status; emptyText?: string; onRetry?: () => void; children?: ReactNode }) {
  if (status === "ready") return <>{children}</>;
  if (status === "loading")
    return (
      <div role="status" aria-label="Loading" className="space-y-2 py-4">
        {[100, 80, 60].map((w) => <div key={w} style={{ width: `${w}%` }} className="h-3 animate-pulse rounded bg-rule" />)}
      </div>
    );
  return (
    <div role={status === "error" ? "alert" : "status"} className="flex min-h-28 flex-col items-start justify-center gap-2">
      <p className={status === "error" ? "text-terra" : "text-muted"}>{status === "error" ? "Could not load this data." : emptyText}</p>
      {status === "error" && onRetry && <Button onClick={onRetry}>Try again</Button>}
    </div>
  );
}
