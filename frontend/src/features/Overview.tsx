import { useState } from "react";
import { ChartContainer, DataTable, Kpi, type Column } from "../components/data";
import { StateView } from "../components/states";
import { Section } from "../components/ui";
import { defaults, Filters } from "./Filters";

const cols = (...h: string[]): Column<never>[] => h.map((header, i) => ({ header, numeric: i > 0, cell: () => null }));
const Table = ({ title, heads, className }: { title: string; heads: string[]; className?: string }) => (
  <Section title={title} className={className}><DataTable<never> caption={title} columns={cols(...heads)} rows={[]} rowKey={() => ""} /></Section>
);
const Figures = ({ labels }: { labels: string[] }) => (
  <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-5">{labels.map((l) => <Kpi key={l} label={l} value={null} />)}</div>
);

export function Overview() {
  const [filters, setFilters] = useState(defaults);
  return (
    <>
      <h1 className="mb-4 text-[28px]">Overview</h1>
      <Filters value={filters} onChange={setFilters} />
      <div className="grid gap-8 xl:grid-cols-3">
        <Section title="Business performance" className="space-y-4 xl:col-span-2">
          <Kpi large label="Revenue" value={null} note="No data connected yet" />
          <Figures labels={["Operating contribution", "Net profit", "Cash balance", "Receivables", "Revenue growth"]} />
        </Section>
        <Section title="Needs attention"><StateView status="empty" emptyText="No alerts yet." /></Section>
        <ChartContainer title="Revenue and expenses" status="empty" className="xl:col-span-2" />
        <Section title="Operations"><div className="grid grid-cols-2 gap-4">{["Loads booked", "Trips completed", "In progress", "On-time delivery", "Empty return km"].map((l) => <Kpi key={l} label={l} value={null} />)}</div></Section>
        <ChartContainer title="Profitability trend" status="empty" />
        <ChartContainer title="Cash flow" status="empty" />
        <ChartContainer title="Revenue by customer" status="empty" />
        <Table className="xl:col-span-3" title="Fleet" heads={["Vehicle", "Status", "Utilisation", "Revenue", "Contribution", "EMI due"]} />
        <Table title="Customers" heads={["Customer", "Bookings", "Outstanding", "Profit"]} />
        <Table className="xl:col-span-2" title="Routes" heads={["Route", "Fuel est.", "Toll", "Total cost", "Contribution"]} />
        <Section title="Expenses" className="xl:col-span-3"><Figures labels={["Fuel cost", "Mileage", "Toll cost", "Maintenance", "Cost per km"]} /></Section>
      </div>
    </>
  );
}
