# Praful Roadlines: Implementation Checklist

Companion to `ARCHITECTURE_AND_MIGRATION_PLAN.md`. Nothing here is complete yet.

**Every phase also requires:** migrations apply to dev, build passes, tests pass and are recorded with date and result, RLS and grants ship with each new table, owner has reviewed the screens.

## Phase 1. Architecture and database foundation

**Tasks**

- [ ] Owner answered questions 1–8
- [ ] Private GitHub repository created; current code committed and tagged
- [ ] `.gitignore` covers `.env*` (keeps `.env.example`)
- [ ] Dev Supabase project created in Mumbai
- [ ] `supabase/` initialised and linked
- [ ] Base migrations: schemas, triggers, audit, roles
- [ ] `npm ci && npm run build` result recorded

**Acceptance criteria**

- [ ] Empty dev database can be rebuilt from migrations only
- [ ] CI build is green
- [ ] No secrets in Git

## Phase 2. Authentication and security

**Tasks**

- [ ] Public sign-up disabled
- [ ] `profiles`, `user_roles`, `has_role` and policies
- [ ] Login, logout, reset, session handling, route guard
- [ ] Owner MFA
- [ ] `admin-users` Edge Function
- [ ] Private buckets and storage policies
- [ ] SMTP configured

**Acceptance criteria**

- [ ] Anonymous requests return no data
- [ ] Deactivated user loses access
- [ ] Admin blocked from owner-only tables
- [ ] Built bundle contains no secret key

## Phase 3. Fleet, drivers, customers

**Tasks**

- [ ] Vehicles, ownership, compliance
- [ ] Drivers and documents
- [ ] Customers, contacts, rates, routes
- [ ] Expiry alerts list

**Acceptance criteria**

- [ ] Six vehicles and all drivers verified by owner
- [ ] Duplicate registration rejected
- [ ] Upload and signed-URL view work by role

## Phase 4. Bookings and trips

**Tasks**

- [ ] Booking and trip numbering
- [ ] Status functions and history
- [ ] Odometer, loaded and empty km
- [ ] Assignments and POD/LR capture
- [ ] Phone-friendly daily board

**Acceptance criteria**

- [ ] Invalid status change rejected
- [ ] Double-booked driver or vehicle rejected
- [ ] Two weeks of real trips recorded

## Phase 5. Fuel and expenses

**Tasks**

- [ ] Categories and money accounts
- [ ] Expense and fuel entry with receipt
- [ ] Driver advance and settlement
- [ ] Service, breakdown, schedules, tyres

**Acceptance criteria**

- [ ] Duplicate submit creates one record
- [ ] Fuel intervals match hand calculation
- [ ] One month matches pump and FASTag statements

## Phase 6. Finance and billing

**Tasks**

- [ ] CA approves chart of accounts, GST mode, invoice format
- [ ] Invoices, receipts, allocations, credit notes
- [ ] Loans, installments, salaries
- [ ] Ledger posting, reversal, period close
- [ ] Opening balances loaded

**Acceptance criteria**

- [ ] Every journal entry balances
- [ ] EMI splits principal and interest
- [ ] Partial payment leaves correct outstanding
- [ ] One month accepted by accountant

## Phase 7. Dashboard and analytics

**Tasks**

- [ ] Reporting views and functions
- [ ] Overview connected; filters work
- [ ] Charts with theme tokens
- [ ] Vehicle, customer, route views

**Acceptance criteria**

- [ ] Totals reconcile to ledger
- [ ] Unknown values show a dash
- [ ] Usable on a phone in both themes

## Phase 8. Advanced intelligence

**Tasks**

- [ ] Rule registry and runs
- [ ] Rebuilt rules with thresholds
- [ ] Stable recommendation identity, evidence, history
- [ ] Nightly `pg_cron` run in IST terms

**Acceptance criteria**

- [ ] Dismissed item stays dismissed the next day
- [ ] Cleared condition becomes RESOLVED
- [ ] Each rule has positive, negative and boundary tests
- [ ] Actual and estimated amounts are labelled differently

## Phase 9. Reports and data quality

**Tasks**

- [ ] P&L, cash flow, ageing, vehicle statement
- [ ] CSV and print
- [ ] Data quality checks and alerts
- [ ] Forecasts only where history suffices

**Acceptance criteria**

- [ ] Exports reconcile to screen
- [ ] Missing data is listed with a way to fix it
- [ ] CSV formula injection neutralised

## Phase 10. Production deployment and testing

**Tasks**

- [ ] Paid plans approved
- [ ] Production Supabase and Vercel configured
- [ ] Manual-approval migration workflow
- [ ] Encrypted nightly backup and Storage copy
- [ ] Runbook
- [ ] Old backend and Docker files removed; credentials rotated

**Acceptance criteria**

- [ ] Restore drill succeeded
- [ ] Role and end-to-end tests pass on production configuration
- [ ] Preview deployments use dev data only
- [ ] One month parallel run reconciled

## Minimum viable release

- [ ] Phases 1–5 accepted
- [ ] Invoices, payments, allocations, ageing from Phase 6
- [ ] Paid plans, backups and restore drill done **before** the first real record
- [ ] One month run alongside existing books
