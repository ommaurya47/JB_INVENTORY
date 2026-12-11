import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth/guard";
import { getWorkspaceCounts } from "@/lib/services/maintenance";
import { getDatabaseKind, getSettings } from "@/lib/services/settings";
import { resetDataAction, saveSettingsAction } from "./actions";

export const metadata: Metadata = { title: "Settings" };

type SearchParams = Record<string, string | string[] | undefined>;

function first(value: string | string[] | undefined): string {
  if (typeof value === "string") return value;
  if (Array.isArray(value)) return value[0] ?? "";
  return "";
}

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  await requireAdmin();
  const params = await searchParams;
  const ok = first(params.ok);
  const error = first(params.error);
  const [settings, databaseKind, counts] = await Promise.all([
    getSettings(),
    getDatabaseKind(),
    getWorkspaceCounts(),
  ]);

  const hasTestData =
    counts.products +
      counts.suppliers +
      counts.receipts +
      counts.productions +
      counts.dispatches +
      counts.customMaterialTypes >
    0;

  return (
    <div className="space-y-6">
      <header>
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-emerald-700">Admin</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900 md:text-3xl">
          Settings
        </h1>
        <p className="mt-1 max-w-2xl text-sm text-slate-500">
          Company name, report branding and the defaults used when recording production.
          Currency is fixed to Indian rupees for this app.
        </p>
      </header>

      {ok && (
        <div
          role="status"
          className="rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-3 text-sm text-emerald-800"
        >
          {ok.slice(0, 200)}
        </div>
      )}
      {error && (
        <div
          role="alert"
          className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-3 text-sm text-rose-700"
        >
          {error.slice(0, 200)}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[1.1fr_0.9fr]">
        <section className="card p-6">
          <h2 className="text-base font-semibold text-slate-900">Business defaults</h2>
          <p className="mt-1 text-xs text-slate-500">
            These values are shared by everyone who signs in.
          </p>

          <form action={saveSettingsAction} className="mt-5 space-y-4">
            <div>
              <label htmlFor="companyName" className="label">
                Company name
              </label>
              <input
                id="companyName"
                name="companyName"
                type="text"
                required
                maxLength={80}
                defaultValue={settings.companyName}
                className="field mt-1.5"
              />
              <p className="mt-1 text-xs text-slate-500">
                Shown in the sidebar, on the sign-in screen and at the top of reports.
              </p>
            </div>

            <div>
              <label htmlFor="companyAddress" className="label">
                Company address
              </label>
              <textarea
                id="companyAddress"
                name="companyAddress"
                rows={3}
                maxLength={300}
                defaultValue={settings.companyAddress}
                placeholder="Street, city, state, PIN"
                className="field mt-1.5 resize-y"
              />
              <p className="mt-1 text-xs text-slate-500">
                Optional. Printed under the company name on reports and exports.
              </p>
            </div>

            <div>
              <label htmlFor="companyLogoUrl" className="label">
                Logo URL
              </label>
              <input
                id="companyLogoUrl"
                name="companyLogoUrl"
                type="url"
                inputMode="url"
                maxLength={500}
                defaultValue={settings.companyLogoUrl}
                placeholder="https://example.com/logo.png"
                className="field mt-1.5"
                aria-describedby="logo-url-hint"
              />
              <p id="logo-url-hint" className="mt-1 text-xs text-slate-500">
                Optional. Use a public http(s) image URL. Reports fall back to a
                two-letter monogram when the logo is empty or cannot be loaded.
              </p>
            </div>

            <div>
              <label htmlFor="defaultWastagePct" className="label">
                Default wastage %
              </label>
              <input
                id="defaultWastagePct"
                name="defaultWastagePct"
                type="number"
                required
                min={0}
                max={99.99}
                step="0.01"
                defaultValue={settings.defaultWastagePct}
                className="field mt-1.5"
              />
              <p className="mt-1 text-xs text-slate-500">
                New production runs start with this value. It stays editable on each run.
              </p>
            </div>

            <div>
              <label htmlFor="currency" className="label">
                Currency
              </label>
              <input
                id="currency"
                type="text"
                value={`${settings.currency} — Indian rupees (₹)`}
                readOnly
                className="field mt-1.5 bg-slate-50 text-slate-600"
                aria-describedby="currency-hint"
              />
              <p id="currency-hint" className="mt-1 text-xs text-slate-500">
                Fixed for this app. All rates, bills and reports use ₹.
              </p>
            </div>

            <button type="submit" className="btn-primary">
              Save settings
            </button>
          </form>
        </section>

        <div className="space-y-6">
          <section className="card p-6">
            <h2 className="text-base font-semibold text-slate-900">Hosting</h2>
            <dl className="mt-4 space-y-3 text-sm">
              <div className="flex items-center justify-between gap-3">
                <dt className="text-slate-500">Database</dt>
                <dd className="font-medium text-slate-900">
                  {databaseKind === "postgres" ? "Hosted Postgres (Neon)" : "Local PGlite"}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-slate-500">Environment</dt>
                <dd className="font-medium capitalize text-slate-900">
                  {process.env.NODE_ENV === "production" ? "Production" : "Development"}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-slate-500">DATABASE_URL</dt>
                <dd className="font-medium text-slate-900">
                  {process.env.DATABASE_URL?.trim() ? "Configured" : "Not set"}
                </dd>
              </div>
            </dl>
            <p className="mt-4 text-xs text-slate-500">
              {databaseKind === "postgres"
                ? "Records are stored in your hosted Postgres database, so everyone sees the same data."
                : "This device is using the embedded local database. Set DATABASE_URL on Vercel to use Neon."}
            </p>
          </section>

          <section className="card p-6">
            <h2 className="text-base font-semibold text-slate-900">Accounts</h2>
            <p className="mt-1 text-xs text-slate-500">
              Admins can add family members, reset passwords and deactivate accounts. Every person
              should sign in with their own account so reports show who recorded each dispatch.
            </p>
          </section>
        </div>
      </div>

      <section className="rounded-2xl border border-rose-200 bg-rose-50/70 p-6">
        <h2 className="text-base font-semibold text-rose-900">Delete all test data</h2>
        <p className="mt-1 max-w-3xl text-sm leading-relaxed text-rose-800">
          Permanently removes <strong>{counts.products} products</strong> (
          {counts.productMicrons} micron rows), <strong>{counts.suppliers} suppliers</strong>,{" "}
          <strong>{counts.receipts} material receipts</strong>,{" "}
          <strong>{counts.productions} production runs</strong> and{" "}
          <strong>{counts.dispatches} dispatches</strong>
          {counts.customMaterialTypes > 0
            ? `, plus ${counts.customMaterialTypes} custom material type${
                counts.customMaterialTypes === 1 ? "" : "s"
              }`
            : ""}
          . Your {counts.users} login{counts.users === 1 ? "" : "s"}, company settings and the
          built-in RPET / MPET / APET material types are kept.
        </p>

        {hasTestData ? (
          <>
            <form
              action={resetDataAction}
              className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-end"
            >
              <div className="sm:max-w-xs sm:flex-1">
                <label htmlFor="confirm" className="label text-rose-900">
                  Type RESET to confirm
                </label>
                <input
                  id="confirm"
                  name="confirm"
                  type="text"
                  required
                  autoComplete="off"
                  placeholder="RESET"
                  className="field mt-1.5 border-rose-200 focus:border-rose-400 focus:ring-rose-200"
                />
              </div>
              <button
                type="submit"
                className="inline-flex items-center justify-center rounded-lg border border-rose-300 bg-white px-4 py-2.5 text-sm font-semibold text-rose-700 transition hover:bg-rose-100"
              >
                Delete all data
              </button>
            </form>
            <p className="mt-3 text-xs text-rose-700">
              This cannot be undone. Export any report you still need first.
            </p>
          </>
        ) : (
          <p className="mt-4 rounded-lg border border-rose-200 bg-white px-3.5 py-3 text-sm text-rose-700">
            There is no test data left. New records will appear here as you add them.
          </p>
        )}
      </section>
    </div>
  );
}
