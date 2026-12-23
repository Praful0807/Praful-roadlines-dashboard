import { useState, type ReactNode } from "react";
import { Bell, FileText, Fuel, IndianRupee, LayoutDashboard, Menu, Moon, Route, Settings, Sun, Truck, Users, Waypoints, Wrench } from "lucide-react";
import { Button } from "../components/ui";

export const sections = [
  ["Overview", LayoutDashboard], ["Fleet", Truck], ["Operations", Waypoints], ["Fuel & Expenses", Fuel], ["Route Intelligence", Route],
  ["Customers", Users], ["Finance", IndianRupee], ["Maintenance", Wrench], ["Intelligence", Bell], ["Reports", FileText], ["Settings", Settings],
] as const;
export const slug = (s: string) => s.toLowerCase().replace(/[^a-z]+/g, "-");

export function Shell({ active, children }: { active: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [theme, setTheme] = useState(document.documentElement.dataset.theme ?? "light");
  const toggle = () => {
    const next = theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem("theme", next); } catch { /* storage unavailable */ }
    setTheme(next);
  };
  return (
    <div onKeyDown={(e) => e.key === "Escape" && setOpen(false)} className="min-h-screen lg:grid lg:grid-cols-[15rem_minmax(0,1fr)]">
      <button type="button" className="sr-only focus:not-sr-only" onClick={() => document.getElementById("main")?.focus()}>Skip to content</button>
      <nav aria-label="Main" className={`${open ? "block" : "hidden"} bg-nav p-3 text-[#ECE7DF] lg:block`}>
        <p className="mb-4 px-2 py-2 font-heading text-base font-semibold">Praful Roadlines</p>
        {sections.map(([name, Icon]) => (
          <a key={name} href={`#${slug(name)}`} onClick={() => setOpen(false)} aria-current={name === active ? "page" : undefined}
            className={`flex items-center gap-3 border-l-2 px-2 py-2 ${name === active ? "border-copper bg-white/10" : "border-transparent opacity-75 hover:opacity-100"}`}>
            <Icon size={16} aria-hidden />{name}
          </a>
        ))}
      </nav>
      <div className="min-w-0">
        <header className="flex h-14 items-center gap-3 border-b border-rule bg-surface px-4">
          <Button variant="ghost" className="lg:hidden" aria-label="Menu" aria-expanded={open} onClick={() => setOpen(!open)}><Menu size={18} /></Button>
          <span className="font-heading font-semibold">{active}</span>
          <Button variant="ghost" className="ml-auto" aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} theme`} onClick={toggle}>{theme === "dark" ? <Sun size={18} /> : <Moon size={18} />}</Button>
        </header>
        <main id="main" tabIndex={-1} className="mx-auto max-w-7xl p-4 md:p-8">{children}</main>
      </div>
    </div>
  );
}
