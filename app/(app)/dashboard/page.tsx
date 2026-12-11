import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/lib/auth/guard";
import { formatDate, formatINR, formatKg, formatNumber, todayISO } from "@/lib/format";
import { getDispatchSummary, getRecentDispatches } from "@/lib/services/dispatch";
import { getMaterialSummary, getRecentReceipts } from "@/lib/services/material";
import { getFinishedStock } from "@/lib/services/product";
import { getProductionSummary, getRecentProductions } from "@/lib/services/production";

export const metadata: Metadata = { title: "Dashboard" };

const PHASES = [
  { title: "Foundation & accounts", detail: "Login, database, app shell", done: true },
  { title: "Material In", detail: "Receipts, suppliers and raw material stock", done: true },
  { title: "Products", detail: "Products with per-micron piece weights", done: true },
  { title: "Production", detail: "Live piece calculation and wastage", done: true },
  { title: "Dispatch", detail: "Sale and wholesale records", done: true },
  { title: "Dashboard & reports", detail: "Live totals, charts, CSV export", done: true },
  {
    title: "Users, settings & deploy",
    detail: "Family accounts, company settings, Vercel + Neon ready",
    done: true,
  },
];

const READY = [
  "Secure sign-in for every family member",
  "Material receipts with type, micron, weight and bill number",
  "Tons or kg input, stored consistently as kg",
  "Suppliers with contact details and receipt history",
  "Live material stock by type and micron",
  "Custom products with per-micron piece weights and prices",
  "Production with live piece calculation, wastage and corrections",
  "Machine, time and cost-per-piece calculators from the desktop app",
  "Dispatch by sale or wholesale with instant stock deduction",
  "Reports by date range with per-product, per-recipient and per-person totals",
  "One-click CSV export for every report table",
  "Admin user management: add family accounts, reset passwords, deactivate safely",
  "Company name and default wastage settings, shared by everyone",
  "Database-backed login throttling that survives restarts",
  "Deploy-ready for Vercel with a hosted Neon Postgres database",
];

function Stat({
  label,
  value,
  hint,
  icon,
}: {
  label: string;
  value: string;
  hint: string;
  icon: React.ReactNode;
}) {
  return (
    <div className="card p-5">
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm font-medium text-slate-500">{label}</p>
        <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
          {icon}
        </span>
      </div>
      <p className="mt-3 text-2xl font-semibold tracking-tight text-slate-900">{value}</p>
      <p className="mt-1 text-xs text-slate-400">{hint}</p>
    </div>
  );
}

function Check({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 20 20" className={className} fill="currentColor" aria-hidden>
      <path
        fillRule="evenodd"
        d="M16.7 5.3a1 1 0 0 1 0 1.4l-7.5 7.5a1 1 0 0 1-1.4 0l-3.5-3.5a1 1 0 1 1 1.4-1.4l2.8 2.8 6.8-6.8a1 1 0 0 1 1.4 0Z"
        clipRule="evenodd"
      />
    </svg>
  );
}

export default async function DashboardPage() {
  const user = await requireUser();
  const firstName = user.name.split(/\s+/)[0] || user.name;

  const today = todayISO();
  const monthStart = `${today.slice(0, 7)}-01`;

  const [
    material,
    recentReceipts,
    finished,
    recentProductions,
    productionSummary,
    recentDispatches,
    dispatchSummary,
  ] = await Promise.all([
    getMaterialSummary(),
    getRecentReceipts(5),
    getFinishedStock(),
    getRecentProductions(5),
    getProductionSummary(),
    getRecentDispatches(5),
    getDispatchSummary({ from: monthStart, to: today }),
  ]);

  const finishedPieces = finished.reduce((total, row) => total + row.stockPieces, 0);

  const completed = PHASES.filter((phase) => phase.done).length;
  const percent = Math.round((completed / PHASES.length) * 100);
  const nextIndex = PHASES.findIndex((phase) => !phase.done);

  return (
    <div className="space-y-8">
      <header>
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-emerald-700">
          Dashboard
        </p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900 md:text-3xl">
          Welcome back, {firstName}
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          {formatDate(new Date())} · Your inventory at a glance.
        </p>
      </header>

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat
          label="Material in stock"
          value={material.totalKg > 0 ? formatKg(material.totalKg) : "—"}
          hint={
            material.groups > 0
              ? `${material.groups} type/micron groups · ${formatNumber(material.totalKg)} kg`
              : "Add your first receipt"
          }
          icon={
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M12 3v12" />
              <path d="m7 10 5 5 5-5" />
              <path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" />
            </svg>
          }
        />
        <Stat
          label="Material value"
          value={material.totalValue > 0 ? formatINR(material.totalValue) : "—"}
          hint={material.receipts > 0 ? `From ${material.receipts} receipts` : "Record rates to see value"}
          icon={
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M6 3h9l4 4v14H6z" />
              <path d="M9 8h5M9 12h6M9 16h4" />
            </svg>
          }
        />
        <Stat
          label="Finished goods"
          value={formatNumber(finishedPieces)}
          hint={
            finished.length > 0
              ? `${finished.length} product/micron lines · ${productionSummary.runs} production runs`
              : "Record production to add pieces"
          }
          icon={
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="m21 8-9-5-9 5 9 5 9-5Z" />
              <path d="M3 8v8l9 5 9-5V8" />
              <path d="M12 13v8" />
            </svg>
          }
        />
        <Stat
          label="Sold this month"
          value={dispatchSummary.dispatches > 0 ? formatINR(dispatchSummary.amount) : "—"}
          hint={
            dispatchSummary.dispatches > 0
              ? `${formatNumber(dispatchSummary.pieces)} pieces · ${dispatchSummary.dispatches} dispatches`
              : "Record a dispatch to see sales"
          }
          icon={
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M3 3v18h18" />
              <path d="M7 16v-4M12 16V7M17 16v-6" />
            </svg>
          }
        />
      </section>

      <div className="grid gap-6 lg:grid-cols-[1.15fr_1fr]">
        <section className="card p-6">
          <div className="flex items-baseline justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Build progress</h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Phase {completed} of {PHASES.length} complete
              </p>
            </div>
            <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700 ring-1 ring-inset ring-emerald-200">
              {percent}% done
            </span>
          </div>

          <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-slate-100">
            <div className="h-full rounded-full bg-emerald-500" style={{ width: `${percent}%` }} />
          </div>

          <ol className="mt-6 space-y-4">
            {PHASES.map((phase, index) => (
              <li key={phase.title} className="flex gap-3">
                <span
                  className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold ${
                    phase.done
                      ? "bg-emerald-600 text-white"
                      : index === nextIndex
                        ? "bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-300"
                        : "bg-slate-100 text-slate-500"
                  }`}
                >
                  {phase.done ? <Check className="h-3.5 w-3.5" /> : index + 1}
                </span>
                <div className="min-w-0">
                  <p
                    className={`text-sm font-medium ${
                      phase.done
                        ? "text-slate-500 line-through decoration-slate-300"
                        : "text-slate-900"
                    }`}
                  >
                    {phase.title}
                  </p>
                  <p className="text-xs text-slate-500">{phase.detail}</p>
                </div>
                {index === nextIndex && (
                  <span className="ml-auto shrink-0 self-start rounded-full bg-slate-900 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-white">
                    Next
                  </span>
                )}
              </li>
            ))}
          </ol>
        </section>

        <div className="space-y-6">
          <section className="card p-6">
            <h2 className="text-base font-semibold text-slate-900">Working now</h2>
            <ul className="mt-4 space-y-3">
              {READY.map((item) => (
                <li key={item} className="flex items-start gap-2.5 text-sm text-slate-600">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
                    <Check className="h-3.5 w-3.5" />
                  </span>
                  {item}
                </li>
              ))}
            </ul>
          </section>

          {user.role === "admin" && (
            <section className="rounded-2xl border border-amber-200 bg-amber-50 p-5">
              <h2 className="text-sm font-semibold text-amber-900">Before you go online</h2>
              <p className="mt-1.5 text-sm leading-relaxed text-amber-800">
                Change the default admin password, then give each family member their own account
                in{" "}
                <Link href="/users" className="font-medium underline underline-offset-2">
                  Users
                </Link>
                . Set your company name and starting wastage in{" "}
                <Link href="/settings" className="font-medium underline underline-offset-2">
                  Settings
                </Link>
                . The README has the Vercel + Neon deployment steps.
              </p>
            </section>
          )}
        </div>
      </div>

      <section className="card overflow-hidden">
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5">
          <h2 className="text-sm font-semibold text-slate-900">Recent dispatches</h2>
          <Link
            href="/dispatch"
            className="text-xs font-medium text-emerald-700 hover:text-emerald-800"
          >
            View all
          </Link>
        </div>

        {recentDispatches.length === 0 ? (
          <div className="px-6 py-10 text-center">
            <p className="text-sm font-medium text-slate-900">No dispatches recorded yet.</p>
            <p className="mt-1 text-sm text-slate-500">
              Record a dispatch to remove finished pieces from stock.
            </p>
            <Link href="/dispatch/new" className="btn-primary mt-4">
              Record dispatch
            </Link>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[700px] text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <th className="px-5 py-2.5">Date</th>
                  <th className="px-5 py-2.5">Recipient</th>
                  <th className="px-5 py-2.5">Product</th>
                  <th className="px-5 py-2.5">Channel</th>
                  <th className="px-5 py-2.5 text-right">Pieces</th>
                  <th className="px-5 py-2.5 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {recentDispatches.map((dispatch) => (
                  <tr key={dispatch.id} className="hover:bg-slate-50/60">
                    <td className="whitespace-nowrap px-5 py-3 text-slate-600">
                      {formatDate(dispatch.dispatchDate)}
                    </td>
                    <td className="px-5 py-3 font-medium text-slate-900">
                      {dispatch.recipient}
                    </td>
                    <td className="px-5 py-3">
                      <span className="text-slate-700">{dispatch.productName}</span>
                      <span className="block text-xs text-slate-400">{dispatch.micron} µm</span>
                    </td>
                    <td className="whitespace-nowrap px-5 py-3">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${
                          dispatch.channel === "sale"
                            ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
                            : "bg-sky-50 text-sky-700 ring-sky-200"
                        }`}
                      >
                        {dispatch.channel === "sale" ? "Sale" : "Wholesale"}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-5 py-3 text-right font-medium text-slate-900">
                      {formatNumber(dispatch.quantity)}
                    </td>
                    <td className="whitespace-nowrap px-5 py-3 text-right text-slate-600">
                      {dispatch.amount !== null ? formatINR(dispatch.amount) : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="card overflow-hidden">
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5">
          <h2 className="text-sm font-semibold text-slate-900">Recent production</h2>
          <Link
            href="/production"
            className="text-xs font-medium text-emerald-700 hover:text-emerald-800"
          >
            View all
          </Link>
        </div>

        {recentProductions.length === 0 ? (
          <div className="px-6 py-10 text-center">
            <p className="text-sm font-medium text-slate-900">No production recorded yet.</p>
            <p className="mt-1 text-sm text-slate-500">
              Record a run to deduct material and add finished pieces to stock.
            </p>
            <Link href="/production/new" className="btn-primary mt-4">
              Record production
            </Link>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <th className="px-5 py-2.5">Date</th>
                  <th className="px-5 py-2.5">Product</th>
                  <th className="px-5 py-2.5">Material used</th>
                  <th className="px-5 py-2.5 text-right">Wastage</th>
                  <th className="px-5 py-2.5 text-right">Pieces</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {recentProductions.map((run) => (
                  <tr key={run.id} className="hover:bg-slate-50/60">
                    <td className="whitespace-nowrap px-5 py-3 text-slate-600">
                      {formatDate(run.productionDate)}
                    </td>
                    <td className="px-5 py-3">
                      <span className="font-medium text-slate-900">{run.productName}</span>
                      <span className="block text-xs text-slate-400">{run.micron} µm</span>
                    </td>
                    <td className="px-5 py-3 text-slate-600">
                      {run.materialType} · {run.materialMicron} µm
                      <span className="block text-xs text-slate-400">
                        {formatNumber(run.materialWeightKg)} kg
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-5 py-3 text-right text-slate-600">
                      {formatNumber(
                        run.materialWeightKg > 0
                          ? (run.calculatedWastageKg / run.materialWeightKg) * 100
                          : 0,
                      )}
                      %
                    </td>
                    <td className="whitespace-nowrap px-5 py-3 text-right font-medium text-slate-900">
                      {formatNumber(run.actualPieces)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="card overflow-hidden">
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5">
          <h2 className="text-sm font-semibold text-slate-900">Recent material receipts</h2>
          <Link href="/material-in" className="text-xs font-medium text-emerald-700 hover:text-emerald-800">
            View all
          </Link>
        </div>

        {recentReceipts.length === 0 ? (
          <div className="px-6 py-10 text-center">
            <p className="text-sm font-medium text-slate-900">No receipts yet.</p>
            <p className="mt-1 text-sm text-slate-500">
              Record what arrived and your raw material stock appears here.
            </p>
            <Link href="/material-in/new" className="btn-primary mt-4">
              Add a receipt
            </Link>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <th className="px-5 py-2.5">Date</th>
                  <th className="px-5 py-2.5">Bill</th>
                  <th className="px-5 py-2.5">Material</th>
                  <th className="px-5 py-2.5 text-right">Weight</th>
                  <th className="px-5 py-2.5 text-right">Bill total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {recentReceipts.map((receipt) => (
                  <tr key={receipt.id} className="hover:bg-slate-50/60">
                    <td className="whitespace-nowrap px-5 py-3 text-slate-600">
                      {formatDate(receipt.receiptDate)}
                    </td>
                    <td className="px-5 py-3">
                      <span className="font-medium text-slate-900">{receipt.billNo}</span>
                      <span className="block text-xs text-slate-400">
                        {receipt.supplierName ?? "No supplier"}
                      </span>
                    </td>
                    <td className="px-5 py-3 text-slate-600">
                      {receipt.materialType} · {receipt.micron} µm
                    </td>
                    <td className="whitespace-nowrap px-5 py-3 text-right font-medium text-slate-900">
                      {formatNumber(receipt.weightKg)} kg
                    </td>
                    <td className="whitespace-nowrap px-5 py-3 text-right text-slate-600">
                      {receipt.totalAmount !== null ? formatINR(receipt.totalAmount) : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
