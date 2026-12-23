import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, SelectHTMLAttributes } from "react";

const variants = {
  primary: "bg-copper text-on-copper border-copper",
  secondary: "bg-surface border-rule",
  ghost: "border-transparent",
};
export function Button({ variant = "secondary", className = "", ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: keyof typeof variants }) {
  return <button type="button" className={`inline-flex h-9 items-center gap-2 rounded border px-3 font-medium hover:brightness-95 disabled:opacity-50 ${variants[variant]} ${className}`} {...p} />;
}

const control = "h-9 rounded border border-rule bg-surface px-2 text-ink aria-[invalid=true]:border-terra";
function Field({ label, error, children }: { label: string; error?: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1 text-xs text-muted">
      {label}{children}
      {error && <span className="text-terra">{error}</span>}
    </label>
  );
}
export function Input({ label, error, ...p }: InputHTMLAttributes<HTMLInputElement> & { label: string; error?: string }) {
  return <Field label={label} error={error}><input className={control} aria-invalid={!!error} {...p} /></Field>;
}
export function Select({ label, options, ...p }: SelectHTMLAttributes<HTMLSelectElement> & { label: string; options: string[] }) {
  return <Field label={label}><select className={control} {...p}>{options.map((o) => <option key={o}>{o}</option>)}</select></Field>;
}
export function Section({ title, action, className = "", children }: { title: string; action?: ReactNode; className?: string; children: ReactNode }) {
  return (
    <section className={`min-w-0 border-t border-rule pt-3 ${className}`}>
      <div className="mb-3 flex items-center justify-between gap-2"><h2 className="text-base">{title}</h2>{action}</div>
      {children}
    </section>
  );
}
