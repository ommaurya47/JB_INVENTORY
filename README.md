# JB Inventory

Inventory management for a PET-based pet product manufacturer: raw material receipts,
production, dispatch and live stock — built for use from any phone or computer.

**Status: Phase 7 of 7 complete** — foundation, accounts, material receipts, suppliers,
raw-material stock, products with per-micron piece weights, production with live piece
calculation and wastage, dispatch by sale or wholesale, the production/time/cost
calculators ported from the JB Plast desktop app, date-ranged reports with CSV export,
family user accounts, shared settings, and a deploy-ready Vercel + Neon setup.

---

## What works today

- Email + password sign-in with 30-day sessions
- Session guard on every app page; sign-out clears the session immediately
- Change your own password (signs out other devices)
- **Users** (admins) — add a family account, choose admin or member, reset a password,
  deactivate an account, and delete only accounts that own no saved records
- **Settings** (admins) — company name used across the app, default production wastage, and
  live hosting/database status; currency is fixed to ₹
- **Role split** — admins manage users and settings; members use the inventory,
  production, dispatch and reports screens
- Login throttling is stored in the database (8 failures per email in 15 minutes), so it
  survives a restart and applies across serverless instances
- **Material In** — receipts with type, micron, weight (kg or ton), bill number, GST,
  part-payments and payment reminders
- **Suppliers** — contact details, GST number, activate/deactivate, linked receipt counts
- **Material types** — RPET, MPET, APET plus any custom type you add; remove or restore them
  at any time
- **Inventory** — live raw-material stock grouped by type + micron, with values
- **Products** — your own products, each with a piece weight (grams) for every micron,
  optional sale and wholesale prices, categories, SKU and low-stock thresholds
- **Production** — record runs against a material type + micron, with a **live piece
  calculation**, optional sheet/shot weight + cavities (same whole-shot method as the Material
  plan calculator), editable wastage and an optional actual-piece correction
- **Calculators** — production from raw material, machine output, time-to-finish and cost per
  piece, ported from the JB Plast desktop app and filled from your saved products
- **Dispatch** — send finished goods out by **sale or wholesale** with recipient, quantity,
  optional rate per piece, changeable GST, payment due date, part-payments, payment status and
  payment reminders
- Live stock on both sides: production deducts raw material and adds finished pieces;
  dispatch removes finished pieces
- **Reports** — pick any date range for production, material consumption, sales by product,
  sales by recipient and sales by team member, with a CSV export for every table
- Dashboard shows real material totals, finished pieces, sold-this-month value, production and
  dispatch activity
- Embedded Postgres (PGlite) — no database to install for local use
- Production-ready Postgres via `DATABASE_URL` (Neon) — one environment variable
- Security headers on every response and a deploy-ready Vercel configuration
- Responsive app shell for desktop and phone
- Health check at `/api/health`

### Material In basics

- Every receipt stores a **canonical weight in kg**; 1 ton is saved as 1,000 kg.
- Stock is grouped by **material type + micron**.
- Bill number is required; supplier, rate per kg and amount are optional.
- Enter a rate per kg or the amount before GST; the other is calculated.
- **Roll count** — optional number of rolls that arrived in the bill; shown as its own column
  in the receipt list.
- **GST** — each bill has its own GST percentage (18% by default). The form shows the amount
  before GST, the GST amount and the **total bill including GST**.
- **Due date** — bill date + 45 days by default, editable per bill.
- **Payment status** — Unpaid, Partially paid, Paid or Overdue. A bill is overdue when the due
  date has passed and money is still owed.
- **Payments** — record each part-payment with its date, amount and method (Cash, UPI, NEFT,
  RTGS or Cheque), plus an optional cheque/UTR reference. Every payment is kept in the receipt
  history and can be removed.
- **Still to pay** — total bill minus all recorded payments, shown on both the list and the
  receipt.
- **Reminders** — choose how many days after the bill date the first reminder appears (default
  7) and how often it repeats (default 7 days; 1 = daily). Both must be within 45 days. The
  Material In list shows bills that need a reminder, with a WhatsApp link when the supplier has
  a phone number. **Mark reminded** records the date and moves the bill to its next repeat date.
- Receipts can be edited or deleted; stock and payment totals recalculate immediately.
- A receipt cannot be edited or deleted if doing so would drop a stock line below what
  production has already consumed.
- **Material types** can be added, removed and restored. Unused types are deleted; types used
  by old receipts or production are archived so history stays correct.

### Products basics

- A product has **one row per micron**, each with its own piece weight in grams.
- The form previews **pieces per kilogram** for every micron as you type.
- Sale and wholesale prices are optional and stored per micron.
- SKUs must be unique when used; categories make filtering easier.
- **Archive** hides a product without deleting it — restore it any time.
- Finished stock is the sum of actual pieces from production minus pieces dispatched.

### Production basics

- A run consumes a specific **material type + micron** and produces one **product + micron**.
- **Shot mode (same as the Material plan calculator).** Enter the **sheet / shot weight** and
  **cavities** to count complete shots:
  - shots = material weight in g ÷ sheet / shot weight in g, rounded down
  - finished pieces = shots × cavities, less the extra rejects percentage
  - runner scrap per shot = shot weight − (cavities × finished weight per piece)
  - total wastage = runner scrap + rejected pieces; leftover raw material is shown separately

  For example, 1 ton of 72 g shots with 4 cavities and 12.5 g pieces gives **13,888 shots**,
  **55,552 pieces**, **22 g runner scrap per shot**, **305.536 kg total wastage** and **0.064 kg
  leftover**, matching the calculator.
- **Piece-weight mode** is the fallback: leave both shot fields blank and the form keeps the
  original calculation (material kg × 1000 ÷ piece weight, reduced by wastage). Entering only
  one shot field is rejected.
- In shot mode the wastage field means **extra rejected pieces** and starts at 0. Runner scrap
  is counted separately. Without shot fields, wastage defaults to the Settings value (3%) and
  covers all material loss.
- **Actual pieces** is optional: leave it blank to use the calculation, or correct it when the
  real output differs. Finished stock always uses the actual count.
- Product name, micron and piece weight are **snapshotted** on each run, so later product edits
  never rewrite history. Shot weight and cavities are snapshotted too.
- Saving deducts the **entered material weight** from stock and adds finished pieces immediately.
  Leftover material in shot mode is reported for information and does not return to stock.
  Editing recalculates both; deleting returns the material and removes the pieces.
- A run cannot consume more of a material + micron than is available, and finished pieces cannot
  weigh more than the shot.
- The production formula lives in exactly one place — `lib/production-calc.ts`. When the final
  formula is confirmed, replace only that function (and its tests).

### Calculators basics

The desktop app's three calculators now live in **Calculators** and share the same formulas:

- **Material plan** — from raw material weight (kg or ton) to finished pieces, or from a target
  piece count back to the material you need. Enter the sheet/shot weight, cavities and finished
  weight per piece. The plan counts complete shots and reports finished pieces, runner scrap per
  shot, total wastage and any leftover material. For example, a 72 g shot with 4 cavities and
  12.5 g pieces from 1 ton makes 13,888 shots and 55,552 pieces, with 22 g of runner scrap per
  shot and 305.536 kg of total wastage. Total wastage is runner scrap plus rejected pieces;
  leftover raw material is shown separately.
- **Machine output** — cavities × shots per minute × running hours, with pieces per hour and the
  raw material the run will consume.
- **Time plan** — enter a sample (pieces and hours) and a target to get pieces per hour, running
  hours, full working days and leftover hours.
- **Cost per piece** — material and conversion, less scrap credit, plus the carton share, with
  the cost per carton.
- Pick a saved product to fill its finished piece weight automatically, or type a weight for a
  one-off estimate.
- All formulas are pure functions in `lib/calculators.ts` with unit tests, so the browser preview
  and any future screen use the same numbers.

### Reports basics

- Choose any **from/to date range**, or use the quick presets: This month, Last 30 days,
  This year, All time.
- **Summary cards** show material consumed, pieces produced, pieces dispatched and sales value
  for the range.
- **Production by product** — runs, material used, calculated vs actual pieces and wastage
  (kilograms and percentage of material), grouped by product and micron.
- **Material consumption** — kilograms consumed by material type and micron, with each line's
  share of the total.
- **Sold by product** — sale and wholesale pieces and value per product and micron.
- **Sold by recipient** and **sold by team member** — who bought the most and which login
  recorded each dispatch.
- Every table has an **Export CSV** button; the header also exports the summary. Files are named
  with the report and date range.
- Reports read saved records only: pieces produced are the actual counts, and material is what
  production consumed, not what was purchased.
- Date and CSV helpers live in `lib/reports.ts` with unit tests; aggregates are in
  `lib/services/reports.ts`.

### Dispatch basics

- A dispatch records a **recipient**, optional **recipient GST No**, **delivery address**, number of
  **boxes/cartons**, a **product + micron**, a **quantity**, and a **channel** of Sale or Wholesale.
- The recipient GST number is validated as a 15-character GSTIN and is shown in the dispatch list.
- The delivery address is optional, appears under the recipient and can be searched.
- Boxes is an optional whole number for how many boxes or cartons were sent; the list has a
  **Boxes** column.
- Quantity is always whole pieces. It cannot be larger than finished stock for that product and
  micron.
- Rate per piece and the amount before GST are optional. Entering one calculates the other;
  entering both keeps both exactly as entered.
- **GST is changeable per dispatch and defaults to 18%.** The list shows the total bill including
  GST plus the before-GST base and the GST rate.
- The **payment due date** defaults to 45 days after the dispatch date and can be changed per bill.
- Record **full or part-payments** with a date, amount and method — **Cash, UPI, NEFT, RTGS or
  Cheque** — plus an optional cheque number or UTR reference.
- Each dispatch shows a live **payment status** (Not received, Partially received, Received,
  Overdue), the amount still to receive and its complete payment history.
- **Reminders** — choose how many days after the dispatch date the first reminder appears
  (default 7) and how often it repeats (default 7 days; 1 = daily). Both must be within 45 days.
  The Dispatch list shows dispatches that still need money today. **Mark reminded** records the
  date and moves it to the next repeat date; reminders stop once the amount is received in full.
- Dispatches recorded before GST was added keep their original total with 0% GST, so no historic
  bill changes.
- The list sale or wholesale price for the selected product, micron and channel is used as the
  default rate, and you can override it.
- Product name, micron and piece weight are **snapshotted** on each dispatch, so later product
  edits never rewrite history.
- Saving removes pieces from finished stock immediately. Editing recalculates stock; deleting
  returns the pieces.
- Production edits and deletes are blocked if they would leave dispatched pieces without
  production behind them.

### Accounts and settings basics

- There is **no public sign-up**. An admin creates each family member's account in **Users**
  with a temporary password; the person can change it from Account after signing in.
- **Admins** can open Users and Settings. **Members** are redirected to the dashboard if they
  try those pages, and those links are hidden from their navigation.
- Safety rules stop an admin from locking everyone out: you cannot deactivate or demote
  yourself, and the last active admin cannot be deactivated or demoted.
- An account that owns receipts, production runs or dispatches is **deactivated rather than
  deleted**, so reports keep their history. Accounts with no records can be deleted cleanly.
- Reset a member's password from their manage page; every device signed into that account is
  signed out.
- **Settings → Company name** changes the name and logo mark in the sidebar and on the
  sign-in screen. **Default wastage %** is the starting value on new production runs; each run
  can still change it.
- Sign-in is rate-limited in Postgres: 8 failed attempts for one email within 15 minutes
  blocks further tries until the window ends. A successful sign-in clears the counter.

### Starting from zero (delete test data)

**Settings → Delete all test data** is an admin-only clean slate. Type `RESET` (any letter case)
and confirm; the panel shows exactly what will be removed before you do.

| Deleted | Kept |
|---|---|
| Material receipts, suppliers and custom material types | User accounts and active sessions |
| Products and their micron piece weights | Company name, currency and default wastage |
| Production runs and dispatches | Built-in RPET / MPET / APET types |
| Sign-in attempt counters | `schema_migrations` (the database stays up to date) |

Everything runs in one transaction, so it either fully succeeds or changes nothing. It cannot be
undone — export any report you still need from **Reports** first. The panel hides the form and
says “There is no test data left” once the workspace is empty.

---

## Requirements

- **Node.js 22 or newer** (developed on Node 26)
- npm (comes with Node)

No Docker, no separate database server, no build tools.

---

## First run

```bash
npm install
npm run db:setup
npm run dev
```

Open <http://localhost:3000>.

The seed script prints the admin login on first run:

| | |
|---|---|
| Email | `admin@jbinventory.local` |
| Password | `admin12345` |

**Change that password right after signing in** — Account → Change password.
To choose different credentials before seeding, edit `.env.local`
(see `.env.example`).

---

## Everyday commands

| Command | What it does |
|---|---|
| `npm run dev` | Development server with hot reload at `localhost:3000` |
| `npm run build` | Production build |
| `npm start` | Run the production build |
| `npm run typecheck` | TypeScript checks |
| `npm test` | Unit tests (password hashing, units, formatting, production, calculators, dispatch + GST totals, reports/CSV, receipts/GST/reminders, supplier GST numbers, user rules, settings) |
| `npm run db:migrate` | Apply pending SQL migrations |
| `npm run db:seed` | Create the first admin + default settings (idempotent) |
| `npm run db:setup` | Migrate + seed |

---

## Database

The app uses **Postgres SQL** everywhere. Which server it talks to depends on one variable:

| `DATABASE_URL` | Database | Use |
|---|---|---|
| empty | PGlite in `.data/pg` | Local development, works offline |
| set | Any Postgres / Neon | Production and shared use |

Migrate any Postgres with `npm run db:migrate`; it reads `DATABASE_URL` from `.env.local` or the
environment. In development the app also applies pending migrations automatically on first use.
A `schema_migrations` table records what has run.

**Backup (local):** stop the app and copy the `.data/pg` folder.
**Backup (Neon):** use the Neon dashboard, or export any report as CSV from Reports.

---

## Going online (Vercel + Neon)

The app is ready to host for free on Vercel with a free Neon Postgres database in Singapore,
so every phone in the family sees the same data. **Render works too:** `render.yaml` at the
repo root defines the same app as a long-running Node server. Platform variable lists and
first-deploy steps live in [`deploy/README.md`](deploy/README.md).

1. **Create the database.** In [Neon](https://neon.tech) create a project in the
   **Singapore** region. Copy the **pooled** connection string — its host contains
   `-pooler`. It looks like
   `postgresql://user:password@ep-…-pooler.ap-southeast-1.aws.neon.tech/neondb?sslmode=require`.
2. **Push the code** to a GitHub repository, then import that repository in
   [Vercel](https://vercel.com). The framework is detected as Next.js automatically.
   Vercel builds with `npm run db:migrate && npm run build` (configured in `vercel.json`),
   so every deployment applies pending migrations before building.
3. **Set the environment variable** `DATABASE_URL` in Vercel → Project → Settings →
   Environment Variables, using the pooled string from step 1. Add the same variable to
   Preview and Production, with build-time visibility selected (the build runs the
   migrations). The full variable list is in [`deploy/vercel.env.example`](deploy/vercel.env.example).
4. **Create the schema and first admin once.** From your own machine, with the production
   string in `.env.local` (or exported in the shell), run:

   ```bash
   npm run db:setup
   ```

   That applies every migration and creates the admin from the `SEED_ADMIN_*` variables. It is
   idempotent, so running it again is safe.
5. **Deploy.** Open the deployment, sign in as the admin,
   change the password, then add each family member in **Users**.

Notes:

- Use the **pooled** Neon connection string on Vercel; serverless functions open many short
  connections and the pooler keeps that healthy.
- In production, sessions and login throttling are stored in Postgres, so a restart does not
  sign anyone out or reset the limit.
- `GET /api/health` reports `{ "status": "ok", "database": "postgres" }` once the database is
  reachable.
- Set `SEED_ADMIN_EMAIL` to a real address and a strong `SEED_ADMIN_PASSWORD` before the first
  `db:setup` if you do not want the development defaults.

---

## Project layout

```
app/
  login/              sign-in page + server action
  (app)/              authenticated area (shared shell + guard)
    dashboard/        dashboard + recent receipts
    inventory/        live raw-material and finished-goods stock
    reports/          date-ranged reports + CSV export route
    material-in/      receipt list, new + edit forms, actions
    products/         product list, new + edit forms, actions
    production/       production list, new + edit forms, actions
    calculators/      material, machine, time and cost planners
    dispatch/         dispatch list, new + edit forms, actions
    suppliers/        supplier management
    users/            admin account list, add/edit, password reset, safe delete
    settings/         admin company name, default wastage, hosting status
    account/          profile + change password
  api/health/         health check
components/
  app-nav.tsx         sidebar, mobile header, navigation
  receipt-form.tsx    client form with kg/ton, GST, due date and reminder previews
  receipt-payment-panel.tsx payment totals, part-payment form and history
  material-type-manager.tsx add, remove and restore material types
  status-badge.tsx    payment status badge (received wording on dispatch)
  product-form.tsx    client form with dynamic micron rows and pcs/kg previews
  production-form.tsx client form with live pieces, shot breakdown, wastage and actual-piece override
  calculators.tsx     tabbed material, machine, time and cost calculators
  dispatch-form.tsx   client form with live stock, GST, totals and due-date previews
  dispatch-payment-panel.tsx dispatch payment totals, part-payment form and history
lib/
  db/                 driver abstraction, migrations
  auth/               password hashing, sessions, guards, actions, durable login throttling
  production-calc.ts  the single production formula: whole-shot mode + piece-weight fallback
  calculators.ts      machine, time, material-needed and cost formulas
  receipts.ts         GST, payment status, outstanding, due dates and reminders
  gst.ts              supplier GSTIN normalising and validation
  reports.ts          date-range normalisation and CSV generation
  dispatch-calc.ts    rate/amount helpers for dispatches
  users.ts            account validation and admin safety rules
  settings.ts         settings validation and wastage clamping
  services/material.ts receipts, stock, suppliers queries
  services/product.ts  products, variants, finished-stock queries
  services/production.ts production CRUD, summaries, stock availability
  services/dispatch.ts dispatch CRUD, GST/payment totals, summaries, filters
  services/reports.ts report aggregates for the screen and CSV export
  services/users.ts    account queries, create/update/delete, activity counts
  services/settings.ts cached shared settings + database kind
  format.ts           INR, weights, pcs/kg, dates, brand mark
db/migrations/        numbered .sql files
deploy/               deployment docs + per-platform env templates
render.yaml           Render blueprint (must stay at the repo root)
vercel.json           Vercel config (must stay at the repo root)
scripts/              migrate + seed CLIs
tests/                node:test unit tests
```

---

## Roadmap

| Phase | Scope |
|---|---|
| ✅ 1 | Foundation, database, accounts, app shell |
| ✅ 2 | Material types, suppliers, Material In, raw material stock |
| ✅ 3 | Products with per-micron weights, finished stock |
| ✅ 4 | Production with wastage and live piece calculation |
| ✅ 5 | Dispatch (sale / wholesale) with real-time stock, desktop-app calculators |
| ✅ 6 | Dashboard totals, date-ranged reports, CSV export |
| ✅ 7 | Family user accounts, shared settings, deploy to Vercel + Neon |
| ✅ 8 | Material In GST, part-payments, payment status and reminders |

---

## Security notes

- Passwords are hashed with **scrypt** and a unique salt; plaintext is never stored.
- Session tokens are random 256-bit values; only their SHA-256 hash is stored.
- Session cookies are `HttpOnly`, `SameSite=Lax`, and `Secure` in production.
- Login failures use one generic message so emails cannot be probed.
- Changing a password invalidates every other session.
- Deactivating an account or resetting its password signs out every device.
- Login attempts are rate-limited in the database: 8 failures per email in 15 minutes.
- Only admins can manage users or change settings; every action re-checks the role on the
  server, not just in the navigation.
- Responses carry `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, a strict
  referrer policy, a restricted permissions policy, and HSTS in production.
