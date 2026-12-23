import { useCallback, useEffect, useState } from "react";
import { StateView, type Status } from "../components/states";
import { Button, Select } from "../components/ui";

type Rec = { id: string; rule: string; subject: string; periodEnd: string; priority: string; confidence: string; impact: number | null; evidence: string; action: string; status: string };
type Event = { from: string; to: string; at: string };
const words = (s: string) => s.replace(/([a-z])([A-Z0-9])/g, "$1 $2").replace(/_/g, " ").toLowerCase().replace(/^./, (c) => c.toUpperCase());
async function api(path: string, init?: RequestInit) {
  const r = await fetch(`/api/intelligence${path}`, init);
  if (!r.ok) throw new Error(String(r.status));
  return r.headers.get("content-type")?.includes("json") ? r.json() : null;
}

export function Intelligence() {
  const [status, setStatus] = useState("All");
  const [priority, setPriority] = useState("All");
  const [rows, setRows] = useState<Rec[]>([]);
  const [state, setState] = useState<Status>("loading");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState("");
  const [history, setHistory] = useState<Record<string, Event[]>>({});

  const load = useCallback((signal?: AbortSignal) => {
    const q = new URLSearchParams();
    if (status !== "All") q.set("status", status);
    if (priority !== "All") q.set("priority", priority);
    setState("loading");
    return api(`?${q}`, { signal }).then((d: Rec[]) => { setRows(d); setState(d.length ? "ready" : "empty"); })
      .catch(() => { if (!signal?.aborted) setState("error"); });
  }, [status, priority]);
  useEffect(() => { const c = new AbortController(); load(c.signal); return () => c.abort(); }, [load]);

  const act = async (what: string, job: () => Promise<unknown>, reload = true) => {
    setBusy(true); setFailed("");
    try { await job(); if (reload) { setHistory({}); await load(); } } catch { setFailed(`Could not ${what}. Try again.`); }
    setBusy(false);
  };

  return (
    <>
      <h1 className="mb-4 text-[28px]">Intelligence</h1>
      <div className="mb-4 flex flex-wrap items-end gap-3">
        <Select label="Status" value={status} onChange={(e) => setStatus(e.target.value)} options={["All", "NEW", "ACCEPTED", "DISMISSED", "DONE"]} />
        <Select label="Priority" value={priority} onChange={(e) => setPriority(e.target.value)} options={["All", "HIGH", "MEDIUM", "LOW"]} />
        <Button variant="primary" disabled={busy} onClick={() => act("run the analysis", () => api("/run", { method: "POST" }))}>Run analysis</Button>
      </div>
      {failed && <p role="alert" className="mb-3 text-terra">{failed}</p>}
      <StateView status={state} emptyText="No recommendations for these filters." onRetry={() => load()}>
        <ul>
          {rows.map((r) => (
            <li key={r.id} className={`border-b border-l-4 border-b-rule py-3 pl-3 ${r.priority === "HIGH" ? "border-l-terra" : r.priority === "MEDIUM" ? "border-l-copper" : "border-l-rule"}`}>
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="text-base">{words(r.rule)}: {r.subject}</h2>
                <span className="font-mono tabular-nums">{r.impact === null ? "Impact not calculable" : `₹${Number(r.impact).toLocaleString("en-IN")} estimated`}</span>
              </div>
              <p className="text-xs text-muted">{words(r.priority)} priority · {words(r.confidence)} confidence · {words(r.status)} · 90 days to {r.periodEnd}</p>
              <p className="my-1">{r.action}</p>
              <dl className="flex flex-wrap gap-x-4 text-xs">{Object.entries(JSON.parse(r.evidence) as Record<string, number>).map(([k, v]) => <div key={k} className="flex gap-1"><dt className="text-muted">{words(k)}</dt><dd className="font-mono">{v}</dd></div>)}</dl>
              <div className="mt-2 flex flex-wrap gap-2">
                {["ACCEPTED", "DISMISSED", "DONE"].filter((s) => s !== r.status).map((s) => <Button key={s} disabled={busy} aria-label={`Mark ${words(r.rule)} for ${r.subject} as ${words(s)}`} onClick={() => act("save the review", () => api(`/${r.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status: s }) }))}>{words(s)}</Button>)}
                <Button variant="ghost" onClick={() => act("load history", async () => { const h = await api(`/${r.id}/history`); setHistory((x) => ({ ...x, [r.id]: h })); }, false)}>History</Button>
              </div>
              {history[r.id] && <ul className="mt-1 text-xs text-muted">{history[r.id].length ? history[r.id].map((h) => <li key={h.at}>{words(h.from)} to {words(h.to)}, {h.at.slice(0, 16)}</li>) : <li>Not reviewed yet.</li>}</ul>}
            </li>
          ))}
        </ul>
      </StateView>
    </>
  );
}
