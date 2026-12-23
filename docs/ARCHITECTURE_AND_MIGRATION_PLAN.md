# Praful Roadlines: Architecture and Migration Plan

Prepared: 23 December 2026. Basis: the contents of `praful-roadlines-deploy.zip` (38 files, no Git history).

**How to read this report.** Statements are marked where it matters:

- **Verified**: read directly in the source code.
- **Inferred**: follows from the code but was not executed.
- **Assumption**: something about your business or deployment that the code cannot show.
- **Recommendation**: my proposed decision.

**What was and was not executed**

| Check | Result |
|---|---|
| Read all source, SQL, config and CI files | Done |
| TypeScript parse of `frontend/src` with a global `tsc` 6.0.3, no dependencies | No syntax errors reported. This is **not** a type check. |
| `npm ci && npm run build` | **Not run successfully**: no network access, packages missing from cache |
| `mvn verify` | **Not run**: Maven and dependencies unavailable |
| `test_rules.py` (SQL rules) | **Not run**: PostgreSQL and `pgserver` unavailable |
| Live deployment, Supabase project, GitHub repository | **Not inspected**: no access |

Nothing below claims that a build or test passes. SQL defects are found by reading the code and should each be reproduced with a test when fixed.

---

## 1. Executive summary

**Verified state.** The repository is an early prototype. It contains a well-made UI shell, one working-by-design screen (Intelligence), eight SQL intelligence rules and a 9-table skeleton database. It contains **no way to enter any business data**: no screen or API creates a vehicle, trip, expense, maintenance job or invoice. In daily use today, the only source of data is the demo SQL script or manual SQL.

| Question the business wants answered | Can the current code answer it? |
|---|---|
| How much money is the business making? | No. Trips and routes carry no revenue. |
| Which vehicles are profitable? | No. Only an operating cost per km. |
| Which customers or routes contribute most? | No. No revenue per trip. |
| Where is money wasted? | Partly, if expenses are typed in by SQL. |
| Which vehicles are underused? | Partly (rule exists, with a confidence defect). |
| Which customers pay late? | Partly (no partial payments). |
| Repair or replace? Afford another vehicle? What next? | No. |

**The five findings that matter most**

1. **Review decisions do not persist across days.** The duplicate check includes the run date, so a dismissed recommendation returns as `NEW` on the next day's run (section 10.1).
2. **No revenue model.** Profitability cannot be built on the current tables.
3. **No data entry.** This, not analytics, is the real gap.
4. **Hosting terms.** Vercel's Hobby plan is for non-commercial use only, so a business needs Pro. Supabase Free has no backups and pauses when idle. Plan for about **US$45 per month** before tax and usage (section 12.1). This affects your "no paid services" restriction and needs your decision.
5. **Supabase now requires explicit grants.** New `public` tables are not reachable from the browser until granted. Every migration must include grants and RLS together.

**Recommendation.** Keep the design system and the intelligence *ideas*. Retire the Java backend. Start a fresh Supabase schema through versioned migrations (do not port the Flyway history). Build data capture and correct money handling first, then analytics.

**Next phase:** Phase 1, architecture and database foundation.

---

## 2. Existing project audit

### 2.1 Inventory

| Area | Files | Notes |
|---|---|---|
| Frontend | React 19.1.1, TypeScript 5.9.2, Vite 7.1.5, Tailwind 4.1.13, Recharts 3.1.2, lucide-react | Versions pinned, lockfile present |
| Backend | Spring Boot 4.1.0, Java 21, JDBC, JPA, Flyway | 4 production classes |
| Database | 3 migrations, 1 demo script | 8 schemas, 9 tables, 2 functions, 1 trigger |
| Tests | 1 JUnit test, 1 Python SQL script | No frontend tests |
| Deploy | `docker-compose.yml`, 3 Dockerfiles, `nginx.conf`, `vercel.json`, `DEPLOY.md` | Conflicts with the target architecture |
| CI | `.github/workflows/ci.yml` | Maven verify and frontend build; SQL tests not included |

### 2.2 Status by feature

Status key: **Implemented** (code complete for its scope, not executed here), **Partial**, **Placeholder** (UI only), **Missing**, **Defective**.

| Feature | Status | Evidence |
|---|---|---|
| App shell, sidebar, mobile menu, light/dark theme | Implemented | `app/Shell.tsx`, `design/tokens.css` |
| Hash navigation between 11 sections | Implemented | `main.tsx` |
| Reusable KPI, table, chart container, loading/empty/error states | Implemented | `components/*` |
| Overview dashboard | Placeholder | Every KPI is `value={null}`; every table has `rows={[]}`; every chart is `status="empty"`. No request is made. |
| Overview filters | Placeholder | State changes but nothing reads it. Vehicle and customer lists hold only "All". |
| Charts | Placeholder | `ChartContainer` is never given a chart |
| Fleet, Operations, Fuel & Expenses, Route Intelligence, Customers, Finance, Maintenance, Reports, Settings | Missing | "This section is not built yet." |
| Intelligence list, filters, run, status change, history | Implemented, with defects | `features/Intelligence.tsx`, `IntelligenceController.java` |
| Data entry (any entity) | Missing | No write endpoint except recommendation status |
| Authentication | Partial | One shared Basic Auth login (`BasicAuthFilter`); no users, roles, logout or attribution |
| Authorisation / RLS | Missing | No RLS statements; the backend connects with one database user |
| Document storage | Missing | |
| Invoicing and payments | Partial (tables only) | `finance.invoice` has one `paid_on` date |
| Accounting, loans, EMI, payroll | Missing | |
| Audit trail | Partial | Recommendation status changes only, without who |
| Error handling | Implemented | RFC 9457 responses; internal details hidden |

### 2.3 Defects and incorrect implementations

**Database and rules** (`V2__intelligence.sql`, `V3__intelligence_rules.sql`)

| # | Severity | Problem |
|---|---|---|
| D1 | Critical | Uniqueness is `(rule, subject_id, period_end)` and `period_end` is today. Each day creates new `NEW` rows; dismissed or accepted items reappear and duplicates accumulate toward the 200-row list limit. |
| D2 | High | Recommendations are never closed when the condition clears (for example, an invoice gets paid). |
| D3 | High | Trips have no freight amount. Invoices are not linked to trips. |
| D4 | High | `finance.invoice.amount` has no positivity check; no partial payments, invoice number or issue date. |
| D5 | High | `LOW_UTILISATION` passes active days as the sample size, so a fully idle vehicle gets **LOW** confidence and one with 35 active days gets **HIGH**. It also ignores trips still in progress, vehicle status and purchase date. |
| D6 | High | `PAYMENT_DELAY` derives confidence from the invoice count: one certain overdue invoice shows as LOW confidence. |
| D7 | Medium | `UNUSUAL_TRIP_EXPENSE` identifies a trip by ID but shows only the route name, so the user cannot tell which trip. |
| D8 | Medium | `HIGH_OPERATING_COST` divides all vehicle costs by completed-trip km. Missing expense entry distorts the median (a zero median flags any cost). Idle vehicles are excluded. Maintenance can be counted twice if also entered as an expense. |
| D9 | Medium | `MAINTENANCE_INCREASE` cannot fire when the previous window had no job (NULL comparison), so a first large repair is missed. |
| D10 | Medium | `ROUTE_COST_OPPORTUNITY` assumes every trip could cost as little as the cheapest quartile, mixing vehicles and loads. The impact figure is overstated. |
| D11 | Medium | `BOOKING_DECLINE` counts completed trips, not bookings, so late data entry looks like lost business. |
| D12 | Medium | Expense `category` is free text; `Fuel` and `FUEL` behave differently. An expense's vehicle may differ from its trip's vehicle. `completed_on` may precede `started_on`; litres may be negative. |
| D13 | Low | No indexes on foreign keys or date filters. `updated_at` is maintained only on recommendations. |

**Application**

| # | Severity | Problem |
|---|---|---|
| A1 | High | The run date is `LocalDate.now()` in server time. On a UTC host, runs between 00:00 and 05:30 IST use the previous day. |
| A2 | High | The UI labels every impact "estimated", including actual overdue invoice amounts. |
| A3 | Medium | Review history times are database text in the session timezone (likely UTC) and are shown unconverted. |
| A4 | Medium | `frontend/vercel.json` still contains the placeholder `YOUR-BACKEND`. API calls fail on Vercel unless it was edited at deploy time. |
| A5 | Medium | `.gitignore` excludes `.env` but not `.env.local`, the file Vite projects normally use. |
| A6 | Low | JPA is configured with `ddl-auto: validate` but there are no entities. |
| A7 | Low | `README.md` says the API has no authentication; it now has Basic Auth. |

**Tests and delivery**

| # | Problem |
|---|---|
| T1 | `test_rules.py` prints "ALL 8 RULES COVERED" but asserts five rule names, plus the payment-delay review status. Fuel anomaly and low utilisation are never asserted. |
| T2 | The test reruns only on the same date, so it cannot catch D1. |
| T3 | CI does not run the SQL test. The only Java test covers error-message hiding. |
| T4 | The demo script reads as safe, but `DEPLOY.md` instructs loading it into the deployed Supabase database. If that database later receives real data, demo rows will be mixed in. Removing the demo location afterwards may also fail Flyway validation (inferred). |

### 2.4 Reuse decisions

| Verdict | Items |
|---|---|
| **Reuse as is** | `design/tokens.css`, `components/ui.tsx`, `components/states.tsx`, font choices, strict TypeScript config, the "unknown is a dash, never zero" convention in `Kpi` |
| **Reuse with changes** | `Shell.tsx` (router, user menu, role-aware navigation), `data.tsx` (pagination, sorting, value kinds), `Filters.tsx` (real options, shared URL state), `Overview.tsx` (layout kept, wired to data), `Intelligence.tsx` (Supabase calls, IST, impact type), rule logic in V3 (rewritten with fixes), Python test scenarios (as test cases) |
| **Remove later** (after cutover, not now) | `backend/**`, `docker-compose.yml`, all Dockerfiles, `nginx.conf`, `.dockerignore`, the backend rewrite in `vercel.json`, Java CI job |

---

## 3. Current architecture

```mermaid
flowchart LR
  U[Browser] -->|static files| FE[React SPA<br/>Vite build]
  U -->|/api/intelligence<br/>shared Basic Auth| RW{nginx or Vercel rewrite}
  RW --> BE[Spring Boot<br/>container]
  BE -->|JDBC, one DB user| DB[(PostgreSQL<br/>compose or Supabase pooler)]
  BE -->|startup| FW[Flyway migrations]
  FW --> DB
  DB --> FN[analytics.run_intelligence]
```

The Overview page makes no network calls. The Intelligence page is the only consumer of the backend.

## 4. Proposed architecture

```mermaid
flowchart LR
  U[Owner / Admin browser] --> V[Vercel<br/>static React SPA]
  U -->|sign in| AU[Supabase Auth]
  U -->|reads and simple writes<br/>publishable key + user JWT| API[Data API]
  U -->|atomic business actions| RPC[Postgres functions]
  U -->|signed URLs| ST[Storage<br/>private buckets]
  U -->|invite user only| EF[Edge Function<br/>holds secret key]
  API --> DB[(Supabase Postgres<br/>RLS on every table)]
  RPC --> DB
  ST --> DB
  EF --> AU
  CRON[pg_cron nightly] --> DB
  GH[GitHub] -->|deploy| V
  GH -->|manual-approval migration push| DB
  GH -->|nightly pg_dump| BK[(Encrypted off-site backup)]
```

### 4.1 Where logic runs

| Need | Use | Examples |
|---|---|---|
| List, view, filter | Direct query (`supabase-js`) on tables or `security_invoker` views | Vehicle list, trip register |
| Single-row create/update with simple rules | Direct insert/update, protected by constraints and RLS | Customer, driver, vehicle |
| Several rows that must succeed or fail together, numbering, posting, state changes | SQL function called by RPC | `complete_trip`, `issue_invoice`, `record_payment`, `pay_emi`, `void_document` |
| Aggregation and metrics | SQL views and functions | P&L, ageing, vehicle performance |
| Scheduled work | `pg_cron` calling SQL | Intelligence run, document expiry |
| Needs the secret key or an external service | Edge Function | `admin-users` (invite, deactivate). Later: email or WhatsApp alerts. |

Initially there is **one** Edge Function. Calculations never live in two places: the database computes money and metrics; React formats them. Form validation in the browser is for user experience; database constraints are the authority.

**Intelligence flow:** `pg_cron` (20:30 UTC = 02:00 IST) calls `private.run_intelligence(business_date)`; rules read operational and ledger data and write only intelligence tables. The owner can also trigger it through a role-checked RPC.

**Documents:** the file goes to a private bucket; a row in `documents` records its owner entity, type, expiry and path. Viewing uses short-lived signed URLs.

**Frontend additions (recommendation):** `@supabase/supabase-js`, `react-router`, `@tanstack/react-query`, `react-hook-form` with `zod`, and `vitest` with Testing Library. Generated database types keep the client and schema aligned. No separate state library.

## 5. Current versus proposed technology

| Concern | Current | Proposed |
|---|---|---|
| UI | React, TypeScript, Vite, Tailwind, Recharts | Unchanged |
| Routing | Hash string matching | React Router |
| API | Spring Boot REST | Supabase Data API and RPC |
| Database | PostgreSQL via compose or Supabase pooler | Supabase managed Postgres |
| Migrations | Flyway | Supabase CLI (`supabase/migrations`) |
| Auth | Shared Basic password | Supabase Auth, per-person accounts, owner MFA |
| Authorisation | Any password holder can do everything | Roles with Row Level Security |
| Files | None | Supabase Storage |
| Scheduling | Manual button | `pg_cron` plus button |
| Hosting | Docker / two Vercel projects | One Vercel project |
| Tests | Minimal | Vitest, SQL assertions, RLS tests |

---
## 6. Database schema proposal

### 6.1 Conventions

| Topic | Rule |
|---|---|
| Schemas | `public`: tables and views the app uses. `private` (not exposed): helpers, posting logic, scheduled jobs. |
| Primary key | `id uuid primary key default gen_random_uuid()` on every table unless stated |
| Common columns | `created_at timestamptz not null default now()`, `updated_at timestamptz` (trigger), `created_by uuid references profiles` |
| Money | `numeric(14,2)`, INR. Rates `numeric(12,4)`. |
| Distance, fuel | km `numeric(10,1)`, litres `numeric(10,3)` |
| Business dates | `date`, meaning the date in Asia/Kolkata. Default `(now() at time zone 'Asia/Kolkata')::date`. |
| Instants | `timestamptz` |
| Financial year | 1 April to 31 March |
| Deletion | Masters are deactivated. Posted financial documents are voided by reversal, never deleted. |
| Foreign keys | `on delete restrict` unless stated; index every foreign key |
| Grants | Each migration creates the table, enables RLS, adds policies and grants in the same file |

In the tables below, "UQ" means unique and "→" means foreign key.

### 6.2 Identity

| Table and purpose | Important columns and types | Relationships, constraints, indexes |
|---|---|---|
| `profiles`: one per login | `id uuid` (PK, → `auth.users`), `full_name text`, `phone text`, `is_active bool` | 1:1 with auth user; inactive users fail every policy |
| `roles`: role catalogue | `code text` PK (`owner`, `admin`, later `accountant`, `supervisor`, `driver`), `name text` | Referenced by the two tables below |
| `user_roles`: assignments | `user_id uuid` → profiles, `role_code text` → roles | PK (`user_id`,`role_code`); at least one active owner, enforced in the management function |
| `role_permissions`: future fine-grained rights | `role_code text` → roles, `permission text` | PK (`role_code`,`permission`). Seed it, but keep Phase 2 policies role-based. |
| `audit_log`: append-only history | `id bigint identity` PK, `at timestamptz`, `actor uuid`, `table_name text`, `row_id uuid`, `action text`, `old jsonb`, `new jsonb` | Written only by triggers; index (`table_name`,`row_id`), (`at`) |

### 6.3 Fleet

| Table and purpose | Important columns and types | Relationships, constraints, indexes |
|---|---|---|
| `vehicles`: truck master | `registration_no text`, `make`, `model text`, `year int`, `body_length_ft numeric(5,1)`, `gvw_kg int`, `capacity_kg int`, `status text`, `in_service_on date`, `disposed_on date` | UQ normalised registration; status in (active, in_repair, idle, sold) |
| `vehicle_ownership`: purchase and ownership | `vehicle_id` → vehicles, `ownership_type text`, `owner_name text`, `purchased_on date`, `purchase_cost`, `residual_value numeric(14,2)`, `useful_life_months int`, `sold_on date`, `sale_value numeric(14,2)` | Cost ≥ 0, residual ≤ cost; one current row per vehicle (partial UQ) |
| `vehicle_loans`: finance agreements | `vehicle_id`, `lender text`, `principal numeric(14,2)`, `annual_rate numeric(12,4)`, `tenure_months int`, `emi_amount numeric(14,2)`, `first_due_on date`, `status text` | → vehicles; principal > 0; index (`status`) |
| `loan_installments`: repayment schedule | `loan_id`, `seq int`, `due_on date`, `principal_due`, `interest_due`, `penalty`, `paid_amount numeric(14,2)`, `paid_on date`, `status text` | → vehicle_loans; UQ (`loan_id`,`seq`); index (`due_on`) where unpaid. Use the lender's schedule, not a computed one. |
| `vehicle_compliance`: insurance, national and state permits, fitness, PUC, road tax | `vehicle_id`, `type text`, `provider text`, `number text`, `valid_from date`, `valid_to date`, `premium_or_fee numeric(14,2)`, `insured_value numeric(14,2)` | → vehicles; `valid_to >= valid_from`; index (`type`,`valid_to`). One table because all share validity and renewal alerts. |
| `documents`: vehicle, driver and other files | `entity_type text`, `entity_id uuid`, `doc_type text`, `storage_path text`, `mime_type text`, `size_bytes int`, `expires_on date` | UQ path; index (`entity_type`,`entity_id`), (`expires_on`). Replaces separate vehicle and driver document tables; a trigger checks the entity exists. |
| `tyres`: tyre life | `serial_no text`, `brand text`, `purchased_on date`, `cost numeric(14,2)`, `vehicle_id` nullable, `position text`, `fitted_odometer`, `removed_odometer numeric(10,1)`, `status text` | → vehicles; UQ serial; removed ≥ fitted |

### 6.4 People

| Table and purpose | Important columns and types | Relationships, constraints, indexes |
|---|---|---|
| `drivers` | `name text`, `phone text`, `licence_no text`, `licence_valid_to date`, `joined_on date`, `left_on date`, `monthly_salary numeric(14,2)`, `is_active bool` | UQ licence; index (`licence_valid_to`) |
| `driver_salaries`: monthly payable | `driver_id`, `month date`, `basic`, `allowances`, `deductions`, `advance_recovery`, `net_payable numeric(14,2)`, `status text` | → drivers; UQ (`driver_id`,`month`); month is the 1st |
| `driver_advances`: cash given to driver | `driver_id`, `trip_id` nullable, `given_on date`, `amount numeric(14,2)`, `purpose text` (trip, salary), `money_account_id`, `settled_amount numeric(14,2)`, `status text` | → drivers, trips, money_accounts; amount > 0; index open advances |
| `salary_payments` | `salary_id`, `paid_on date`, `amount numeric(14,2)`, `money_account_id`, `reference text` | → driver_salaries; total cannot exceed net payable |

Licence and ID scans go to private storage. Do not store Aadhaar numbers as columns unless you have a clear legal need.

### 6.5 Customers

| Table and purpose | Important columns and types | Relationships, constraints, indexes |
|---|---|---|
| `customers` | `name text`, `gstin text`, `pan text`, `billing_address text`, `state_code text`, `credit_days int`, `credit_limit numeric(14,2)`, `gst_treatment text`, `is_active bool` | UQ GSTIN when present; trigram index on name |
| `customer_contacts` | `customer_id`, `name`, `role`, `phone`, `email text`, `is_primary bool` | → customers |
| `customer_rates`: agreed rates | `customer_id`, `route_id`, `basis text` (per_trip, per_tonne, per_km), `rate numeric(12,4)`, `valid_from`, `valid_to date` | → customers, routes; no overlapping periods (exclusion constraint) |
| `customer_booking_history` | **View** over bookings and trips | No stored duplicate |

### 6.6 Operations

| Table and purpose | Important columns and types | Relationships, constraints, indexes |
|---|---|---|
| `routes`: standard lanes | `origin text`, `destination text`, `planned_km numeric(10,1)`, `planned_toll numeric(14,2)`, `planned_hours numeric(6,1)`, `waypoints jsonb` | UQ (`origin`,`destination`, variant) |
| `bookings`: customer order | `booking_no text`, `customer_id`, `route_id`, `booked_on date`, `pickup_at`, `due_at timestamptz`, `material text`, `weight_kg int`, `freight_amount numeric(14,2)`, `broker_name text`, `status text` | → customers, routes; UQ number; index (`customer_id`,`booked_on`), (`status`) |
| `trips`: execution of a movement | `trip_no text`, `vehicle_id`, `route_id`, `status text`, `planned_start`, `actual_start`, `actual_end timestamptz`, `start_odometer`, `end_odometer numeric(10,1)`, `loaded_km`, `empty_km numeric(10,1)`, `planned_km numeric(10,1)`, `actual_route text` | → vehicles, routes; end ≥ start odometer; loaded + empty = end − start when completed; status in (planned, in_transit, delivered, pod_received, closed, cancelled); index (`vehicle_id`,`actual_start`) |
| `trip_bookings`: links loads to trips | `trip_id`, `booking_id`, `allocated_revenue numeric(14,2)` | PK (`trip_id`,`booking_id`). Supports part loads and return loads. |
| `trip_assignments`: drivers on a trip | `trip_id`, `driver_id`, `role text`, `from_at`, `to_at timestamptz` | → trips, drivers; exclusion constraint against double-booking |
| `trip_stops`: pickup and delivery events | `trip_id`, `booking_id`, `type text`, `place text`, `planned_at`, `actual_at timestamptz`, `lr_no text`, `pod_received_on date` | → trips, bookings; index (`trip_id`) |
| `trip_status_events`: status history | `trip_id`, `from_status`, `to_status text`, `at timestamptz`, `by uuid` | Written by the status function |

The LR (lorry receipt / consignment note) number is recorded because GST treatment as a goods transport agency depends on issuing one. Overlapping active trips per vehicle are blocked.

### 6.7 Fuel, expenses and maintenance

| Table and purpose | Important columns and types | Relationships, constraints, indexes |
|---|---|---|
| `expense_categories` | `code text` PK, `name`, `group text` (direct, overhead, maintenance, finance), `ledger_account_id` | Replaces free text |
| `expenses`: toll, trip, general, maintenance and tyre costs | `category_code`, `expense_date date`, `amount`, `gst_amount numeric(14,2)`, `vehicle_id`, `trip_id`, `driver_id`, `vendor_id`, `service_record_id` (all nullable), `payment_mode text`, `money_account_id`, `advance_id` nullable, `paid_status text`, `receipt_document_id`, `client_ref uuid` | → the masters named; amount > 0; UQ `client_ref` (stops double submission); vehicle must match the trip's vehicle; index (`expense_date`), (`vehicle_id`,`expense_date`), (`trip_id`) |
| `fuel_entries`: purchase detail | `expense_id` UQ, `vehicle_id`, `filled_at timestamptz`, `litres numeric(10,3)`, `rate numeric(12,4)`, `odometer numeric(10,1)`, `is_full_tank bool`, `station text`, `slip_no text` | → expenses; litres > 0; index (`vehicle_id`,`odometer`) |
| `fuel_consumption` | **View**: full-tank to full-tank intervals | Never typed in |
| `vendors`: pumps, garages, tyre dealers | `name`, `type`, `phone`, `gstin text` | Source of payables |
| `service_records`: service and repair | `vehicle_id`, `type text` (preventive, repair), `opened_on`, `closed_on date`, `odometer numeric(10,1)`, `vendor_id`, `description text` | → vehicles, vendors; cost comes from linked expenses via `service_record_id`, so it is counted once |
| `breakdowns` | `vehicle_id`, `trip_id`, `occurred_at`, `resolved_at timestamptz`, `location`, `fault text`, `service_record_id` | → vehicles, trips; index (`vehicle_id`,`occurred_at`) |
| `maintenance_schedules`: preventive plan | `vehicle_id`, `task text`, `every_km int`, `every_days int`, `last_done_on date`, `last_done_km numeric(10,1)` | → vehicles; at least one interval required |

### 6.8 Finance

| Table and purpose | Important columns and types | Relationships, constraints, indexes |
|---|---|---|
| `invoices` | `invoice_no text`, `fy text`, `customer_id`, `issue_date`, `due_date date`, `taxable_amount`, `gst_rate`, `gst_amount`, `total numeric(14,2)`, `gst_mode text` (rcm, forward_5, forward_18), `status text` | → customers; UQ (`fy`,`invoice_no`); immutable once issued; index (`customer_id`,`due_date`) |
| `invoice_lines` | `invoice_id`, `booking_id`, `trip_id`, `description`, `amount numeric(14,2)` | → invoices, bookings, trips; a charge can be billed only once |
| `customer_payments`: receipts and advances | `customer_id`, `received_on date`, `amount`, `tds_amount numeric(14,2)`, `mode`, `reference text`, `money_account_id`, `client_ref uuid` | → customers; amount > 0; UQ `client_ref` |
| `payment_allocations`: partial payments | `payment_id`, `invoice_id`, `amount numeric(14,2)` | → both; cannot exceed payment or invoice balance (checked in function, with row locks) |
| `credit_notes`: deductions, shortages, write-offs | `invoice_id`, `note_date date`, `amount numeric(14,2)`, `reason text` | → invoices |
| `accounts_receivable` | **View**: invoice total − allocations − credits | Never stored |
| `accounts_payable` | **View**: unpaid expenses, salaries and installments | Never stored |
| `money_accounts`: bank, cash, FASTag, fuel card | `name`, `type text`, `opening_balance numeric(14,2)`, `opening_date date`, `last4 text` | No full account numbers |
| `money_transactions`: all bank and cash movements | `account_id`, `txn_date date`, `direction text`, `amount numeric(14,2)`, `activity text` (operating, investing, financing, transfer, owner), `source_type text`, `source_id uuid`, `reconciled_on date` | → money_accounts; bank and cash are account types, not separate tables; index (`account_id`,`txn_date`) |
| `ledger_accounts`: chart of accounts | `code text`, `name text`, `type text` (asset, liability, equity, income, expense), `parent_id` | UQ code; self reference |
| `journal_entries` | `entry_date date`, `narration`, `source_type text`, `source_id uuid`, `reverses_id uuid` | UQ source for non-reversal entries; immutable |
| `journal_lines` | `entry_id`, `account_id`, `debit`, `credit numeric(14,2)`, `vehicle_id`, `customer_id`, `trip_id` | → journal_entries, ledger_accounts; exactly one of debit or credit > 0; deferred trigger requires balance per entry |
| `accounting_periods` | `month date` PK, `closed_at timestamptz` | Posting to a closed month is rejected |
| Financial reports | **Functions/views**: trial balance, P&L, balance sheet, cash flow | Derived from the ledger |

Users never type ordinary journal entries. Posting happens inside the business functions.

| Event | Debit | Credit |
|---|---|---|
| Trip delivered, not billed | Unbilled revenue | Freight income |
| Invoice issued | Receivable | Unbilled revenue, GST payable (forward charge only) |
| Customer advance | Bank | Customer advances (liability) |
| Payment received | Bank, TDS receivable | Receivable |
| Fuel on credit | Fuel expense | Vendor payable |
| Driver advance | Driver advance (asset) | Cash |
| FASTag recharge | FASTag wallet (asset) | Bank |
| Toll debited | Toll expense | FASTag wallet |
| EMI paid | Loan liability (principal), interest expense | Bank |
| Vehicle bought | Vehicle asset | Bank, loan liability |
| Monthly depreciation | Depreciation expense | Accumulated depreciation |

### 6.9 Analytics and intelligence

| Table and purpose | Important columns and types | Relationships, constraints, indexes |
|---|---|---|
| Vehicle performance, trip, customer and route profitability | **Views/functions** with a date range | Do not store; materialise only if measured as slow |
| `kpi_snapshots`: business KPI history | `period_start`, `period_end date`, `scope_type text`, `scope_id uuid`, `metric text`, `value numeric(18,4)`, `completeness numeric(5,4)` | UQ (period, scope, metric) |
| `alerts`: dated operational reminders | `type text`, `entity_type`, `entity_id`, `due_on date`, `severity`, `status text` | UQ open alert per type and entity |
| `intelligence_rules` | `code text` PK, `version int`, `thresholds jsonb`, `enabled bool` | Thresholds editable by owner |
| `intelligence_runs` | `run_date date`, `started_at`, `finished_at timestamptz`, `status`, `error text` | Index (`run_date`) |
| `recommendations` | `rule_code`, `subject_type text`, `subject_id uuid`, `subject_label text`, `status`, `priority`, `confidence text`, `impact numeric(14,2)`, `impact_kind text`, `action text`, `first_seen_on`, `last_seen_on`, `snooze_until date` | → intelligence_rules; **partial UQ (`rule_code`,`subject_id`) where status in (NEW, ACCEPTED)** |
| `recommendation_evidence`: per run | `recommendation_id`, `run_id`, `evidence jsonb`, `calculation text`, `impact`, `confidence` | UQ (`recommendation_id`,`run_id`) |
| `recommendation_history` | `recommendation_id`, `from_status`, `to_status`, `note text`, `by uuid`, `at timestamptz` | Append-only |
| `forecasts` | `metric text`, `for_month date`, `value`, `low`, `high numeric(18,4)`, `method text`, `inputs jsonb`, `generated_at` | Always shown as forecast |
| `data_quality_checks` | `run_id`, `check_code text`, `scope_type`, `scope_id`, `passed`, `failed int`, `details jsonb` | → intelligence_runs; index (`check_code`) |

## 7. Entity relationship diagrams

```mermaid
erDiagram
  profiles ||--o{ user_roles : has
  roles ||--o{ user_roles : grants
  roles ||--o{ role_permissions : defines
  profiles ||--o{ audit_log : acts
  vehicles ||--o{ vehicle_ownership : has
  vehicles ||--o{ vehicle_loans : finances
  vehicle_loans ||--o{ loan_installments : schedules
  vehicles ||--o{ vehicle_compliance : holds
  vehicles ||--o{ tyres : carries
  vehicles ||--o{ documents : files
  drivers ||--o{ documents : files
  drivers ||--o{ driver_salaries : earns
  driver_salaries ||--o{ salary_payments : paid_by
  drivers ||--o{ driver_advances : receives
```

```mermaid
erDiagram
  customers ||--o{ customer_contacts : has
  customers ||--o{ customer_rates : agrees
  routes ||--o{ customer_rates : priced_on
  customers ||--o{ bookings : places
  routes ||--o{ bookings : follows
  bookings ||--o{ trip_bookings : carried_by
  trips ||--o{ trip_bookings : carries
  vehicles ||--o{ trips : runs
  routes ||--o{ trips : uses
  trips ||--o{ trip_assignments : staffed
  drivers ||--o{ trip_assignments : drives
  trips ||--o{ trip_stops : visits
  trips ||--o{ trip_status_events : logs
  trips ||--o{ expenses : incurs
  expense_categories ||--o{ expenses : classifies
  vendors ||--o{ expenses : supplies
  expenses ||--o| fuel_entries : details
  vehicles ||--o{ service_records : serviced
  service_records ||--o{ expenses : costs
  vehicles ||--o{ breakdowns : suffers
  service_records ||--o{ breakdowns : fixes
  vehicles ||--o{ maintenance_schedules : plans
```

```mermaid
erDiagram
  customers ||--o{ invoices : billed
  invoices ||--o{ invoice_lines : contains
  trips ||--o{ invoice_lines : billed_as
  customers ||--o{ customer_payments : pays
  customer_payments ||--o{ payment_allocations : splits
  invoices ||--o{ payment_allocations : settled_by
  invoices ||--o{ credit_notes : reduced_by
  money_accounts ||--o{ money_transactions : records
  ledger_accounts ||--o{ journal_lines : posts
  journal_entries ||--|{ journal_lines : contains
  ledger_accounts ||--o{ expense_categories : maps
```

```mermaid
erDiagram
  intelligence_rules ||--o{ recommendations : produces
  intelligence_runs ||--o{ recommendation_evidence : captures
  recommendations ||--o{ recommendation_evidence : supported_by
  recommendations ||--o{ recommendation_history : tracked_by
  intelligence_runs ||--o{ data_quality_checks : reports
```

`kpi_snapshots`, `alerts`, `forecasts` and `accounting_periods` have no fixed foreign-key parent. Journal and money rows point to their source document through `source_type` and `source_id`. Views (`accounts_receivable`, `accounts_payable`, `customer_booking_history`, `fuel_consumption`) are not drawn. The links from `documents` to vehicles and drivers are logical (`entity_type`, `entity_id`), not database foreign keys.

---
## 8. Authentication and security

### 8.1 Authentication

| Feature | Design |
|---|---|
| Accounts | One per person. Public sign-up **disabled**. |
| First owner | Created in the Supabase dashboard, then granted `owner` by a one-off SQL statement kept out of Git |
| Login / logout | Email and password; `signInWithPassword`, `signOut`; password reset by email (configure your own SMTP before relying on it) |
| Sessions | `supabase-js` persists and refreshes; `onAuthStateChange` drives the UI |
| Protected routes | A route guard improves usability. **RLS is the actual protection.** |
| MFA | TOTP required for owner; policies on owner-only financial actions check `aal2` |
| Deactivation | `profiles.is_active = false` takes effect on the next query because policies read the table |
| Keys | Browser: publishable key. Secret key: Edge Function secrets only. Never a `VITE_` variable. Legacy anon and service_role keys are scheduled for deprecation by the end of 2026, so do not use them. |

### 8.2 Permission helper and policy pattern

```sql
create function private.has_role(variadic wanted text[]) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.user_roles r
    join public.profiles p on p.id = r.user_id
    where r.user_id = (select auth.uid()) and p.is_active and r.role_code = any(wanted))
$$;
revoke all on function private.has_role(text[]) from public;
grant usage on schema private to authenticated;
grant execute on function private.has_role(text[]) to authenticated;

alter table public.vehicles enable row level security;
grant select, insert, update on public.vehicles to authenticated;
create policy vehicles_read on public.vehicles for select to authenticated
  using ((select private.has_role('owner','admin')));
create policy vehicles_insert on public.vehicles for insert to authenticated
  with check ((select private.has_role('owner','admin')));
create policy vehicles_update on public.vehicles for update to authenticated
  using ((select private.has_role('owner','admin')))
  with check ((select private.has_role('owner','admin')));
```

This is a design sketch and has not been run. Rules for all objects: grant nothing to `anon`; views use `security_invoker = true`; revoke default `execute` on functions; every `security definer` RPC checks the role first and sets `search_path = ''`.

### 8.3 Access policy for business tables

R = read, C = create, U = update. No browser role has hard delete on any table. "RPC" means writes only through a checked function.

| Tables | Owner | Admin |
|---|---|---|
| `profiles` | R all; manage through `admin-users` | R; U own name and phone only |
| `roles`, `role_permissions` | R | R |
| `user_roles` | R; changes through `admin-users` | R own |
| `audit_log` | R | None |
| `vehicles`, `vehicle_compliance`, `tyres`, `documents` | RCU | RCU |
| `vehicle_ownership`, `vehicle_loans`, `loan_installments` | RCU, payments by RPC | None (confirm) |
| `drivers`, `driver_advances` | RCU | RCU |
| `driver_salaries`, `salary_payments` | R; RPC | R; RPC to prepare, owner approves |
| `customers`, `customer_contacts` | RCU | RCU |
| `customer_rates` | RCU | R |
| `routes`, `bookings`, `trips`, `trip_bookings`, `trip_assignments`, `trip_stops` | RCU; status by RPC | Same |
| `trip_status_events` | R | R |
| `expense_categories` | RCU | R |
| `expenses`, `fuel_entries`, `vendors`, `service_records`, `breakdowns`, `maintenance_schedules` | RCU; posted rows voided by RPC | RCU until posted period closes |
| `invoices`, `invoice_lines`, `customer_payments`, `payment_allocations` | R; RPC | R; RPC |
| `credit_notes` | R; RPC | R |
| `money_accounts`, `money_transactions` | R; RPC | Cash and FASTag only (confirm) |
| `ledger_accounts`, `journal_entries`, `journal_lines`, `accounting_periods` | R; RPC for adjustments and close | None |
| `kpi_snapshots`, `forecasts` | R | None |
| `alerts`, `data_quality_checks` | R; dismiss by RPC | Same |
| `intelligence_rules` | RU | R |
| `intelligence_runs`, `recommendations`, `recommendation_evidence`, `recommendation_history` | R; review by RPC | R operational rules only |

### 8.4 Storage

| Bucket (all private) | Contents | Access |
|---|---|---|
| `fleet-docs` | RC, insurance, permits, fitness | Owner and admin read and upload |
| `driver-docs` | Licence, identity | Owner and admin; short signed URLs |
| `trip-docs` | LR, POD, receipts | Owner and admin |
| `finance-docs` | Loan papers, statements | Owner only |

Path format `<entity_type>/<entity_id>/<uuid>.<ext>`. Set size and MIME limits (for example 10 MB; PDF, JPEG, PNG). Policies on `storage.objects` check bucket and role. Database backups do not include Storage files, so copy them separately.

### 8.5 Audit and secrets

An `after insert or update or delete` trigger on financial, master and permission tables writes `audit_log`; no role may update it. Secrets live in Supabase function secrets and GitHub Actions secrets. Add `.env*` to `.gitignore` with an exception for `.env.example`. When retiring the old system, rotate the database password and `APP_PASSWORD`, and delete the old backend deployment.

---

## 9. Financial calculation definitions

### 9.1 Concepts that must stay separate

| Do not confuse | Rule |
|---|---|
| Revenue and collections | Revenue is earned when delivery is complete. Collection is money received. |
| Expense and payment | Expense is dated when incurred; payment may be earlier or later. |
| EMI principal and interest | Principal reduces a liability. Only interest is an expense. |
| Vehicle purchase and operating expense | Purchase creates an asset. |
| Depreciation and cash | Depreciation is an expense with no cash movement. |
| Contribution and profit | Contribution ignores fixed costs, depreciation, interest and tax. |
| Outstanding and invoiced | Outstanding = invoice total − payments − TDS − credit notes. |
| GST and revenue | GST collected is owed to government and is never revenue. |

### 9.2 Definitions

| # | Metric | Formula | Needs |
|---|---|---|---|
| 1 | Trip revenue | Freight + billable detention and other charges − credits, excluding GST | Booking amounts |
| 2 | Direct trip cost | Fuel used + toll + trip allowance + loading/unloading + commission + other trip-linked costs | Trip-tagged expenses |
| 3 | Trip contribution | 1 − 2 | |
| 4 | Contribution margin | 3 ÷ 1 | Revenue > 0 |
| 5 | Revenue per km | Revenue ÷ total km; also show per loaded km | Odometer |
| 6 | Fuel cost per km | Fuel cost consumed ÷ km | Full-tank entries |
| 7 | Fuel efficiency | km between full fills ÷ litres added after the first fill, up to and including the last | Odometer on every fill |
| 8 | Utilisation | Days on trip ÷ available days (calendar − repair days) | Trip times, repair dates |
| 9 | Empty ratio | Empty km ÷ total km | Loaded/empty split |
| 10 | Maintenance per km | Trailing 12-month maintenance and tyre cost ÷ km | 12 months of data |
| 11 | Customer profitability | Customer contribution − write-offs − cost of carrying receivables | Cost-of-funds rate |
| 12 | EBITDA | Revenue − operating expenses, before interest, tax, depreciation, amortisation | Complete expenses |
| 13 | Net profit | EBITDA − depreciation − interest ± gain/loss on disposal − income tax | Tax figure from your CA |
| 14 | Cash flow | Operating + investing + financing movements. Policy here: interest paid is financing. Transfers excluded. | All money movements |
| 15 | Receivable ageing | Outstanding by days past due: not due, 1–30, 31–60, 61–90, over 90 | Due dates, allocations |

Fuel bought is not fuel consumed. Per-trip fuel cost = litres consumed (estimated from the vehicle's full-tank efficiency) × average rate, labelled **estimated** until the interval closes. Period P&L uses purchases, with a note if tank levels differ materially.

### 9.3 Worked examples (illustrative figures, not your data)

**One trip.** 560 km loaded, 90 km empty. Freight ₹28,000 plus detention ₹1,500 = **revenue ₹29,500**. Diesel 130 L × ₹92 = ₹11,960; toll ₹2,600; driver trip allowance ₹1,800; loading ₹900; commission ₹1,000 → **direct cost ₹18,260**.

| Metric | Calculation | Result |
|---|---|---|
| Contribution | 29,500 − 18,260 | ₹11,240 |
| Margin | 11,240 ÷ 29,500 | 38.1% |
| Revenue per km / per loaded km | 29,500 ÷ 650 / ÷ 560 | ₹45.38 / ₹52.68 |
| Fuel cost per km | 11,960 ÷ 650 | ₹18.40 |
| Efficiency (assumes full tank both ends) | 650 ÷ 130 | 5.00 km/L |
| Empty ratio | 90 ÷ 650 | 13.8% |

**Utilisation:** 30-day month, 3 repair days, 19 trip days: 19 ÷ 27 = **70.4%**.
**Maintenance per km:** ₹1,44,000 ÷ 72,000 km = **₹2.00**.
**Customer:** revenue ₹1,76,000, direct cost ₹1,12,000, average receivable ₹1,50,000 at 12% a year for one month = ₹1,500. Profitability = 64,000 − 1,500 = **₹62,500** (35.5%).

**One month, six trucks**

| Line | ₹ |
|---|---:|
| Revenue | 9,00,000 |
| Direct trip costs | 5,60,000 |
| Contribution (37.8%) | 3,40,000 |
| Salaries 1,08,000; maintenance and tyres 54,000; insurance/permit/tax share 30,000; admin 28,000 | 2,20,000 |
| **EBITDA** | **1,20,000** |
| Depreciation | 65,000 |
| Interest | 16,000 |
| **Net profit before income tax** | **39,000** |

**Same month, cash.** Collections ₹8,20,000. Paid: direct costs 5,40,000, salaries 1,08,000, maintenance 54,000, annual insurance premium 1,20,000, admin 28,000. Operating cash = **−₹30,000**. EMI ₹62,000 (principal 46,000, interest 16,000) is financing. Net cash = **−₹92,000**, although profit is positive.

Check: EBITDA 1,20,000 − receivable increase 80,000 − premium paid ahead 90,000 + unpaid direct costs 20,000 = −30,000.

**Depreciation (management view):** cost ₹22,00,000, residual ₹6,00,000, 96 months → ₹16,667 per month. Statutory and tax depreciation are your CA's figures.

**Ageing on 23 Dec 2026**

| Invoice | Total | Paid | Due | Outstanding | Bucket |
|---|---:|---:|---|---:|---|
| A | 45,000 | 0 | 5 Dec | 45,000 | 1–30 (18 days) |
| B | 80,000 | 30,000 | 10 Oct | 50,000 | 61–90 (74 days) |
| C | 60,000 | 0 | 5 Jan 2027 | 60,000 | Not due |
| Total | 1,85,000 | 30,000 | | 1,55,000 | |

**Vehicle affordability.** Coverage = monthly cash earnings (EBITDA − tax − owner drawings) ÷ all monthly EMIs. With ₹1,20,000 and EMIs of 62,000 + a proposed 45,000: 1,20,000 ÷ 1,07,000 = **1.12**, before tax and drawings. Against a suggested minimum of 1.5 this is **not affordable**. Use 12 months of actuals, and also test down payment against cash reserve and whether the new truck has confirmed work.

### 9.4 Metrics that are not reliable yet

| Metric | Missing |
|---|---|
| Any revenue or profit figure | Freight amounts |
| Utilisation, empty ratio | Trip times, odometer, loaded/empty km |
| Fuel efficiency | Full-tank flag and odometer |
| Net profit, balance sheet | Opening balances, loan schedules, asset values, tax |
| Cash balance | Every money movement and monthly bank reconciliation |
| Customer risk, declining bookings | At least two full comparison periods |
| Replacement timing | 12+ months of repair and downtime history |
| Forecasts, seasonality | At least 12 months, preferably 24 |

### 9.5 Indian tax points to confirm with your CA

These come from secondary web sources checked on 23 December 2026, not from the gazette.

- **GST:** for a goods transport agency, 5% reverse charge is the default; forward charge options are 5% without input credit or 18% with credit (18% replaced 12% on 22 September 2025). The system stores the mode per invoice and does not hard-code a rate.
- **TDS:** from 1 April 2026 the contractor provisions sit in section 393 of the Income-tax Act, 2025. A transporter owning 10 or fewer goods carriages who gives PAN and a declaration should not have TDS deducted. With six trucks you may qualify.
- **Presumptive taxation:** the former section 44AE scheme is reported as section 58. It affects tax computation, not the management accounts.

---
## 10. Intelligence engine design

### 10.1 Audit of the eight existing rules

Common to all: 90-day window against the previous 90 days, hard-coded thresholds, run by button only, confidence from a generic sample count.

| Rule | What it does now | Main weakness | Decision |
|---|---|---|---|
| `FUEL_ANOMALY` | Trip L/100 km over 1.2× the vehicle's other trips (min 5); HIGH over 1.4× | Mixes loads and routes; partial fills distort; impact needs a linked fuel expense | Rebuild on full-tank intervals |
| `HIGH_OPERATING_COST` | Cost per km over 1.25× fleet median (min 3 vehicles) | D8 | Keep; use ledger costs, require completeness |
| `LOW_UTILISATION` | Trip days below 36 of 90 | D5 | Fix; subtract repair days and pre-service days |
| `UNUSUAL_TRIP_EXPENSE` | Non-fuel cost over 2× route median (min 5) | D7; median includes the trip itself | Fix label and exclude self |
| `PAYMENT_DELAY` | Over 15 days past due; HIGH over 45 | D6; ignores partial payments | Rebuild on receivable view; impact kind "actual outstanding" |
| `MAINTENANCE_INCREASE` | Spend over 1.3× previous window | D9; lumpy by nature | Use trailing 12 months and repeat faults |
| `ROUTE_COST_OPPORTUNITY` | Route average over 1.15× lower quartile | D10 | Compare like vehicle and load; show as a range |
| `BOOKING_DECLINE` | Completed trips down over 40% (prior ≥ 4) | D11 | Use bookings |

### 10.2 How a recommendation works

1. A run checks data completeness first. A rule with insufficient data records "not evaluated" instead of guessing.
2. Each rule returns subject, evidence, calculation text, impact, impact kind, confidence, priority and action.
3. If an open recommendation exists for (rule, subject), update it and add an evidence row. Otherwise create one.
4. `DISMISSED` is not recreated until `snooze_until` passes or the figure worsens by a configured amount.
5. If the condition clears, status becomes `RESOLVED` with a history entry.
6. A run failure is recorded in `intelligence_runs` and shown on screen.

| Attribute | Definition |
|---|---|
| Impact kind | `actual_outstanding`, `actual_variance`, `estimate` (with stated assumption), or `not_calculable` |
| Confidence | HIGH: completeness ≥ 95% and the rule's sample target met. MEDIUM: ≥ 80% and minimum sample. LOW: below that but still usable. A directly observed fact (an overdue invoice) is HIGH if reconciled. |
| Priority | From money at risk, urgency and safety or legal exposure; thresholds in `intelligence_rules` |
| Review status | NEW → ACCEPTED or DISMISSED → DONE; system may set RESOLVED. Reviewer and note recorded. |

These are deterministic SQL rules. A language model is not needed to detect or calculate anything.

### 10.3 Rule catalogue

Thresholds are starting suggestions to be tuned with your history.

| Area | Rule | Trigger and calculation | Impact | Needs | Action |
|---|---|---|---|---|---|
| Fleet | Vehicle losing money | Contribution − fixed costs < 0 for 2 months | Actual shortfall | Ledger tagged by vehicle | Review rates, work mix |
| Fleet | Idle vehicle | No trip or booking for 7 days, not in repair | Estimate: average daily contribution × days | Trips | Allocate work |
| Fleet | Underutilised | Utilisation < 60% over 90 days | Estimate | Repair days | Review allocation |
| Fleet | Service or document due | Within 30 days or 1,000 km | None | Schedules, odometer | Book or renew |
| Fleet | Replacement indicator | 12-month maintenance per km and downtime both rising and above fleet median | Actual variance | 24 months preferred | Compare repair with replace |
| Financial | Unusual expense | Above route or category median by a robust spread | Actual variance | 10+ comparables | Check receipt |
| Financial | Cash shortfall | Cash + expected collections − scheduled payments below reserve in 30 days | Estimate | Reconciled balances | Chase collections, plan payments |
| Financial | Delayed collection | Past due over 15 days | Actual outstanding | Allocations | Follow up |
| Financial | Payment risk | Average delay worsening over 3 months | Estimate | 6 months | Tighten credit |
| Financial | Loan burden | EMIs ÷ trailing cash earnings > 50% | Actual ratio | Schedules, P&L | Defer borrowing |
| Fuel | Abnormal consumption | Interval km/L 15% below vehicle baseline | Estimate: extra litres × rate | 5+ intervals | Check slips, vehicle |
| Fuel | Price change | Average rate up over 5% month on month | Estimate at current usage | Fuel entries | Review rates and pumps |
| Fuel | Mileage deterioration | Downward trend over 6 intervals | Estimate | Intervals | Service vehicle |
| Customer | Declining bookings | Down over 40% on prior 90 days | Estimate: lost contribution | Bookings | Contact customer |
| Customer | High value | Top contribution share | Actual | Trip revenue | Protect relationship |
| Customer | Concentration | One customer over 35% of 12-month revenue | Actual share | Revenue | Broaden base |
| Route | Cost comparison | Same lane and vehicle class, median cost gap | Estimate | 5+ trips each | Compare practices |
| Route | Empty return | Lane with repeated empty return ≥ 3 times a month | Estimate | Loaded/empty km | Seek return loads |
| Route | Actual against planned | Cost or km over plan by 10% | Actual variance | Route plan | Explain difference |
| Growth | Utilisation opportunity | Idle days × median contribution per trip day | Estimate, labelled as capacity not demand | 3 months | Seek loads |
| Growth | Contract opportunity | Regular lane, ≥ 4 loads a month, paid on time | Estimate | Bookings, payments | Offer contract rate |
| Growth | Revenue trend | 3-month average against previous year | Actual | 15 months | Review |
| Growth | Acquisition affordability | Coverage test (9.3), cash buffer, utilisation above 75% | Estimate | 12 months | Decide with accountant |

---

## 11. Dashboard improvement plan

**Keep:** graphite navigation, porcelain background, copper accent, sage and terracotta, Manrope, Inter, IBM Plex Mono, rule-separated sections instead of card grids, and the Needs Attention column. These already match your direction.

| Current issue | Change |
|---|---|
| Every figure is blank | Connect to period-aware views; show "as of" time and data completeness |
| Five secondary KPIs with equal weight | Lead with a money strip: revenue, contribution, profit, cash, receivables. Show how profit and cash differ. |
| Fleet table below charts | Move it up: six trucks fit on one screen, one row each with status, days used, contribution, km/L, EMI due, expiring documents |
| Revenue growth colour logic (`change < 0` is always bad) | Add a "lower is better" option for costs |
| Filters do nothing | Real options, state in the URL, apply to all sections |
| 11 menu items, 9 empty | Show only built sections; group into Operate, Money, Insights |
| No quick actions | Add trip, fuel, expense and payment buttons |
| Desktop-first forms risk | Entry forms designed for a phone: large fields, receipt photo |
| Indian number formatting only on Intelligence | One shared formatter for ₹ (lakh/crore), dates and IST |
| Charts missing | Revenue and expense bars, cash line, contribution by vehicle; each with a table alternative and theme tokens |

Also check colour contrast in both themes, and never use colour alone for priority (the current left border has a text label too, which should stay).

---

## 12. Deployment plan

### 12.1 Cost and licence decision

| Service | Free tier limitation | Paid |
|---|---|---|
| Vercel | Hobby is limited to non-commercial personal use | Pro, from US$20 per month |
| Supabase | No backups, pauses after a week idle, 500 MB database, 1 GB files | Pro, from US$25 per month, 7 days of daily backups |

**Recommendation:** develop against a free Supabase dev project; before real business use take Vercel Pro and Supabase Pro for production. Check current prices before buying. Never put real financial data in an unbacked-up database. A dev project plus a Pro production project may be billed differently depending on how organisations are arranged.

### 12.2 Target repository layout

```
frontend/            src/, package.json, vite.config.ts, vercel.json, .env.example
supabase/
  config.toml
  migrations/        <timestamp>_<name>.sql
  seed.sql           reference data only (categories, roles, chart of accounts)
  functions/admin-users/index.ts
  tests/             SQL assertion files
docs/
.github/workflows/   ci.yml, migrate.yml, backup.yml
```

### 12.3 Supabase setup

1. Create two new projects, dev and prod, in the Mumbai region. Do not reuse a database that received demo data.
2. Authentication: disable sign-ups, set Site URL and redirect URLs, enable TOTP, configure SMTP.
3. Data API: keep automatic exposure of new tables off; grant explicitly in migrations.
4. Commands (no Docker):

```bash
npm i -D supabase
npx supabase init
npx supabase login
npx supabase link --project-ref <dev-ref>
npx supabase migration new <name>
npx supabase db push --dry-run
npx supabase db push
npx supabase gen types typescript --project-id <dev-ref> > frontend/src/lib/database.types.ts
npx supabase functions deploy admin-users --use-api
```

5. Buckets and storage policies are created by migration. Enable `pg_cron` and schedule the run at `30 20 * * *` UTC.
6. Production migrations run only from GitHub Actions with manual approval, after they pass on dev.

`supabase start`, `supabase db dump` and `supabase test db` depend on containers, so this plan does not use them. Backups use `pg_dump` installed on the CI runner; tests run against the dev project.

| Variable | Where | Secret |
|---|---|---|
| `VITE_SUPABASE_URL` | Vercel, `.env.local` | No |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Vercel, `.env.local` | No (safe only with RLS) |
| Secret key | Edge Function runtime | Yes |
| `SUPABASE_ACCESS_TOKEN`, database password | GitHub Actions secrets | Yes |
| Backup encryption key | GitHub secret and an offline copy | Yes |

### 12.4 Vercel

| Setting | Value |
|---|---|
| Git | Private GitHub repository, production branch `main` |
| Root directory | `frontend` |
| Framework | Vite |
| Install / build | `npm ci` / `npm run build` |
| Output | `dist` |
| Node | 22 |
| Environment | Production → prod project; Preview and Development → **dev project only** |

`frontend/vercel.json` after cutover (needed for React Router):

```json
{
  "rewrites": [{ "source": "/(.*)", "destination": "/index.html" }],
  "headers": [{ "source": "/(.*)", "headers": [
    { "key": "X-Content-Type-Options", "value": "nosniff" },
    { "key": "X-Frame-Options", "value": "DENY" },
    { "key": "Referrer-Policy", "value": "strict-origin-when-cross-origin" }
  ] }]
}
```

Do not apply this before cutover, since it removes the current `/api` rewrite. Add a Content Security Policy once all origins are known.

### 12.5 Local development

```bash
cd frontend
npm ci
# create .env.local with the two VITE_ variables for the dev project
npm run dev
npm run build
```

---

## 13. Files to retain, modify and remove

| File | Action | When |
|---|---|---|
| `frontend/src/design/tokens.css`, `components/ui.tsx`, `components/states.tsx` | Retain | |
| `package.json`, lockfile, `tsconfig.json`, `index.html` | Modify: dependencies, test scripts, viewport | Phase 2 |
| `main.tsx`, `app/Shell.tsx` | Modify: router, auth guard, roles | Phase 2 |
| `components/data.tsx` | Modify: pagination, sorting | Phase 3 |
| `features/Filters.tsx`, `features/Overview.tsx` | Modify: real data | Phase 7 |
| `features/Intelligence.tsx` | Modify: Supabase, IST, impact kind | Phase 8 |
| `vite.config.ts` | Modify: remove proxy | Phase 8 |
| `.gitignore`, `README.md`, `.github/workflows/ci.yml` | Modify | Phase 1 |
| `DEPLOY.md`, `vercel.json`, root `.env.example` | Replace | Phase 10 |
| `backend/**`, `docker-compose.yml`, Dockerfiles, `nginx.conf`, `.dockerignore` | Remove after parity; tag the last commit first | Phase 10 |

---

## 14. Implementation roadmap

Every phase ends with the Definition of Done below plus: migrations apply cleanly to dev, `npm run build` passes, RLS tests pass for new tables. Detailed tick lists are in `IMPLEMENTATION_CHECKLIST.md`.

### Phase 1: Architecture and database foundation
- **Objectives:** version control, a reproducible dev database, confirmed business rules.
- **Files:** `supabase/`, `frontend/.env.example`, CI, `.gitignore`, README.
- **Database:** schemas, conventions, `updated_at` and audit functions, roles, `documents` base.
- **Frontend:** none beyond a passing build.
- **Supabase:** dev project, first migrations, type generation.
- **Dependencies:** answers to section 16 questions 1–8; Supabase CLI.
- **Testing:** push to an empty project; run a CI build.
- **Done:** repository on GitHub, green build, schema rebuilt from migrations alone.

### Phase 2: Authentication and security
- **Objectives:** named accounts and enforced permissions.
- **Files:** `lib/supabase.ts`, `features/auth/*`, route guard, `main.tsx`, `Shell.tsx`, `functions/admin-users`.
- **Database:** `profiles`, `user_roles`, `role_permissions`, `has_role`, policies, buckets.
- **Frontend:** login, logout, reset, MFA, user menu.
- **Supabase:** auth settings, Edge Function.
- **Dependencies:** `@supabase/supabase-js`, `react-router`, `@tanstack/react-query`, `vitest`; SMTP account.
- **Testing:** anonymous, inactive, admin and owner against every table.
- **Done:** anonymous gets nothing; admin cannot read owner-only data; no secret in the built bundle.

### Phase 3: Fleet, drivers and customers
- **Objectives:** master data and expiry visibility.
- **Files:** `features/fleet`, `drivers`, `customers`; `data.tsx`; shared form components.
- **Database:** vehicles, ownership, compliance, drivers, customers, contacts, rates, routes, documents.
- **Frontend:** lists, forms, uploads.
- **Supabase:** policies, storage rules.
- **Dependencies:** `react-hook-form`, `zod`; real records from you.
- **Testing:** constraints, uploads, access.
- **Done:** all six vehicles, drivers and active customers entered and checked by the owner.

### Phase 4: Bookings and trips
- **Objectives:** every movement recorded from booking to POD.
- **Files:** `features/bookings`, `features/trips`.
- **Database:** bookings, trips, links, assignments, stops, events; status functions.
- **Frontend:** daily trip board and phone-friendly entry.
- **Supabase:** RPCs for create and complete.
- **Dependencies:** Phase 3.
- **Testing:** invalid transitions, odometer rules, double assignment, part and return loads.
- **Done:** two weeks of real trips recorded without a parallel correction sheet.

### Phase 5: Fuel and expenses
- **Objectives:** complete cost capture.
- **Files:** `features/expenses`, `fuel`, `maintenance`.
- **Database:** categories, vendors, expenses, fuel entries, advances, service records, breakdowns, schedules, tyres, money accounts.
- **Frontend:** quick entry with receipt photo; driver settlement.
- **Supabase:** atomic expense and settlement RPCs.
- **Dependencies:** Phases 3 and 4.
- **Testing:** duplicate submission, advance balance, fuel interval arithmetic.
- **Done:** a month of fuel and toll matches pump bills and the FASTag statement.

### Phase 6: Finance and billing
- **Objectives:** correct invoices, receipts, loans, salaries and ledger.
- **Files:** `features/finance`, invoice print view.
- **Database:** invoices to credit notes, loans, installments, salaries, ledger, periods.
- **Frontend:** billing, receipts, allocation, ageing, EMI calendar.
- **Supabase:** posting, numbering and reversal functions.
- **Dependencies:** CA-approved chart of accounts, GST mode, invoice format, opening balances.
- **Testing:** every journal balances; section 9 examples as fixtures; concurrent payment; reversal.
- **Done:** trial balance balances and one closed month is accepted by your accountant.

### Phase 7: Dashboard and analytics
- **Objectives:** answer profit, cash, vehicle, customer and route questions.
- **Files:** `Overview.tsx`, `Filters.tsx`, charts, route and customer views.
- **Database:** reporting views and functions, `kpi_snapshots`.
- **Frontend:** plan in section 11.
- **Supabase:** `security_invoker` views.
- **Dependencies:** Phases 4–6 data.
- **Testing:** dashboard totals equal ledger totals for the same period.
- **Done:** every figure can be traced to records; unknowns show a dash.

### Phase 8: Advanced intelligence
- **Objectives:** reliable, explainable recommendations.
- **Files:** `Intelligence.tsx`.
- **Database:** tables in 6.9, rule functions, `pg_cron`.
- **Frontend:** evidence, calculation, history, notes.
- **Supabase:** scheduled run and review RPC.
- **Dependencies:** 90 to 180 days of data for comparisons.
- **Testing:** every rule positive, negative and boundary; next-day rerun; dismissed stays dismissed; resolution.
- **Done:** D1, D2 and D5–D11 each have a passing regression test.

### Phase 9: Reports and data quality
- **Objectives:** exports and visibility of missing data.
- **Files:** `features/reports`, `features/quality`.
- **Database:** report functions, `data_quality_checks`, `alerts`, forecasts.
- **Frontend:** P&L, cash flow, ageing, vehicle statement, CSV and print.
- **Supabase:** nightly checks.
- **Dependencies:** closed months.
- **Testing:** exports reconcile; spreadsheet formula injection in CSV is neutralised.
- **Done:** month-end pack produced without manual spreadsheets.

### Phase 10: Production deployment and testing
- **Objectives:** safe, recoverable operation.
- **Files:** `vercel.json`, `migrate.yml`, `backup.yml`, `docs/RUNBOOK.md`; removals.
- **Database:** production migration and opening balances.
- **Frontend:** headers, error reporting.
- **Supabase:** Pro, MFA, security advisor review.
- **Dependencies:** paid plan approval.
- **Testing:** end-to-end journeys, role tests, **a restore drill**.
- **Done:** restore proven, old backend switched off, credentials rotated.

### 14.1 Minimum viable release

Phases 1–5, **plus** invoices, payments, allocations and receivable ageing from Phase 6, **plus** the production basics from Phase 10 (paid plans, backups, restore drill). Deploy those basics before the first real record, not at the end. The release records trips and costs, shows trip contribution and tells you who owes money. It does not yet show accounting profit.

Run it alongside your current books for one month and compare.

---

## 15. Risks and technical decisions

| Risk | Likelihood / impact | Mitigation |
|---|---|---|
| Daily entry is not kept up | High / High | Short phone forms, one owner of each entry, completeness shown on dashboard |
| Wrong profit from incomplete costs | High / High | Completeness gates; label partial periods |
| RLS or grant mistake exposes data | Medium / High | Explicit grants, role tests, security advisor |
| Data loss | Medium / High | Pro backups, off-site dump, Storage copy, restore drill |
| Accounting or GST treatment wrong | Medium / High | CA sign-off before Phase 6 |
| Scope too large for the team | High / Medium | Ship the minimum release first |
| Poor mobile connectivity | Medium / Medium | Idempotent submits, keep unsent drafts; no offline sync at first |
| Vendor changes (keys, grants, pricing) | Medium / Low | Migrations in Git, standard Postgres |
| Single person knows the system | Medium / Medium | Runbook, two owner-level accounts |
| Personal data of drivers and contacts | Low / Medium | Collect the minimum; review obligations under the DPDP Act |

| Decision | Reason |
|---|---|
| Fresh schema, no Flyway port | Skeleton tables lack essential columns |
| `public` plus `private` schemas | Simpler exposure than eight domain schemas |
| Database functions before Edge Functions | Transactions stay next to data |
| One expenses table | Avoids counting a cost twice |
| Automated double-entry | Keeps profit, cash and balances consistent |
| Views before stored analytics | Data volume is small |
| No AI model in calculations | Results must be reproducible |

---

## 16. Questions for the business owner

**Needed in Phase 1**
1. Will you accept about US$45 a month for Vercel Pro and Supabase Pro?
2. Is the old system deployed, and does it hold any real data?
3. What is the business's legal form, and in whose names are the vehicles?
4. Are you GST registered? Which GTA option do you use? Do you issue LRs?
5. Who is your CA, and which books or software do they use today?
6. Who will enter trips, fuel and expenses, and on what device?
7. What may an administrator see: salaries, loans, profit, bank?
8. From what date should records start?

**Needed before finance**

9. Opening balances: bank, cash, FASTag, receivables, payables, advances.
10. Loan details and lender schedules for the two financed vehicles.
11. Purchase price and date of all six vehicles.
12. Invoice numbering and format; typical credit days.
13. Pricing basis: per trip, tonne or km; brokers and commissions.
14. How are driver salary, trip allowance and advances settled?
15. Diesel purchase method: cash, fuel card or credit account? Are tanks filled full?
16. Are owner drawings or family expenses paid from business accounts?

**Needed before intelligence**

17. Minimum cash reserve and acceptable loan coverage.
18. Target utilisation and working days per month.
19. Do you use GPS? Should integration be considered later?
20. Do you hire outside vehicles for loads you cannot carry? If yes, market-vehicle trips need vendor freight cost added to the schema.
