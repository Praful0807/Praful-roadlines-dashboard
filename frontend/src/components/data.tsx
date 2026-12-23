import type { ReactElement, ReactNode } from "react";
import { ResponsiveContainer } from "recharts";
import { StateView, type Status } from "./states";
import { Section } from "./ui";

export type ValueKind = "actual" | "estimated" | "pending" | "forecast";

/** null means unknown. It is shown as a dash, never as zero. */
export function Kpi({ label, value, kind = "actual", note, change, large, loading }: { label: string; value: string | null; kind?: ValueKind; note?: string; change?: number; large?: boolean; loading?: boolean }) {
  return (
    <div className="min-w-0">
      <p className="text-xs text-muted">{label}{kind !== "actual" && <span className="ml-2 border border-rule px-1 capitalize">{kind}</span>}</p>
      {loading ? <StateView status="loading" /> : <p className={`font-mono tabular-nums ${large ? "text-[40px]" : "text-xl"}`}>{value ?? "—"}</p>}
      {change !== undefined && <p className={change < 0 ? "text-terra" : "text-sage"}>{change < 0 ? "Down" : "Up"} {Math.abs(change)}%</p>}
      {note && <p className="text-xs text-muted">{note}</p>}
    </div>
  );
}

export type Column<T> = { header: string; cell: (row: T) => ReactNode; numeric?: boolean };

export function DataTable<T>({ caption, columns, rows, rowKey, status = "ready", emptyText, onRetry }: { caption: string; columns: Column<T>[]; rows: T[]; rowKey: (r: T) => string; status?: Status; emptyText?: string; onRetry?: () => void }) {
  const align = (c: Column<T>) => (c.numeric ? "text-right font-mono tabular-nums" : "text-left");
  return (
    <div className="overflow-x-auto" role="region" aria-label={caption} tabIndex={0}>
      <table className="w-full whitespace-nowrap">
        <caption className="sr-only">{caption}</caption>
        <thead><tr className="border-b border-rule text-xs text-muted">{columns.map((c) => <th key={c.header} scope="col" className={`px-2 py-2 font-medium ${align(c)}`}>{c.header}</th>)}</tr></thead>
        <tbody>{status === "ready" && rows.map((r) => <tr key={rowKey(r)} className="border-b border-rule hover:bg-surface">{columns.map((c) => <td key={c.header} className={`px-2 py-2 ${align(c)}`}>{c.cell(r)}</td>)}</tr>)}</tbody>
      </table>
      {(status !== "ready" || !rows.length) && <StateView status={status === "ready" ? "empty" : status} emptyText={emptyText} onRetry={onRetry} />}
    </div>
  );
}

/** Pass a Recharts chart as the child and use var(--copper) etc. for series colours. */
export function ChartContainer({ title, status, emptyText, onRetry, className, children }: { title: string; status: Status; emptyText?: string; onRetry?: () => void; className?: string; children?: ReactElement }) {
  return (
    <Section title={title} className={className}>
      <StateView status={status} emptyText={emptyText} onRetry={onRetry}>
        {children && <div className="h-64"><ResponsiveContainer>{children}</ResponsiveContainer></div>}
      </StateView>
    </Section>
  );
}
