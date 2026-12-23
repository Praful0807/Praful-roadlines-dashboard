import { StrictMode, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource/inter/400.css";
import "@fontsource/inter/500.css";
import "@fontsource/manrope/600.css";
import "@fontsource/ibm-plex-mono/400.css";
import "./design/tokens.css";
import { sections, Shell, slug } from "./app/Shell";
import { StateView } from "./components/states";
import { Intelligence } from "./features/Intelligence";
import { Overview } from "./features/Overview";

let saved: string | null = null;
try { saved = localStorage.getItem("theme"); } catch { /* storage unavailable */ }
document.documentElement.dataset.theme = saved ?? (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");

const current = () => sections.find(([n]) => `#${slug(n)}` === location.hash)?.[0] ?? "Overview";

function App() {
  const [page, setPage] = useState(current);
  useEffect(() => {
    const onHash = () => setPage(current());
    addEventListener("hashchange", onHash);
    return () => removeEventListener("hashchange", onHash);
  }, []);
  useEffect(() => { document.title = `${page} · Praful Roadlines`; }, [page]);
  return (
    <Shell active={page}>
      {page === "Overview" ? <Overview /> : page === "Intelligence" ? <Intelligence /> : <><h1 className="mb-4 text-[28px]">{page}</h1><StateView status="empty" emptyText="This section is not built yet." /></>}
    </Shell>
  );
}

createRoot(document.getElementById("root")!).render(<StrictMode><App /></StrictMode>);
