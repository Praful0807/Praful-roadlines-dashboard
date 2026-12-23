import { Button, Input, Select } from "../components/ui";

export const defaults = { period: "This month", from: "", to: "", vehicle: "All vehicles", customer: "All customers" };
export type FilterValues = typeof defaults;

export function Filters({ value, onChange }: { value: FilterValues; onChange: (v: FilterValues) => void }) {
  const set = (k: keyof FilterValues) => (e: { target: { value: string } }) => onChange({ ...value, [k]: e.target.value });
  const invalid = value.from && value.to && value.to < value.from;
  return (
    <div className="mb-6 flex flex-wrap items-end gap-3">
      <Select label="Period" value={value.period} onChange={set("period")} options={["This month", "Last month", "This quarter", "This financial year", "Custom"]} />
      {value.period === "Custom" && <>
        <Input label="From" type="date" value={value.from} onChange={set("from")} />
        <Input label="To" type="date" value={value.to} onChange={set("to")} error={invalid ? "Must be on or after From" : undefined} />
      </>}
      <Select label="Vehicle" value={value.vehicle} onChange={set("vehicle")} options={["All vehicles"]} />
      <Select label="Customer" value={value.customer} onChange={set("customer")} options={["All customers"]} />
      <Button variant="ghost" onClick={() => onChange(defaults)}>Reset filters</Button>
    </div>
  );
}
