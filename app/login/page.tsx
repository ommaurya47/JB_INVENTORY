import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { loginAction } from "@/lib/auth/actions";
import { getCurrentUser } from "@/lib/auth/session";
import { brandMark } from "@/lib/format";
import { getSettings } from "@/lib/services/settings";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const user = await getCurrentUser();
  if (user) redirect("/dashboard");

  const { companyName } = await getSettings();
  const { error } = await searchParams;
  const message = typeof error === "string" ? error.slice(0, 200) : "";

  return (
    <div className="grid min-h-screen lg:grid-cols-[1.05fr_1fr]">
      {/* Brand panel */}
      <div className="relative hidden overflow-hidden bg-slate-950 p-12 lg:flex lg:flex-col lg:justify-between">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 opacity-70"
          style={{
            backgroundImage:
              "radial-gradient(60rem 40rem at 10% 0%, rgba(16,185,129,0.22), transparent 60%), radial-gradient(40rem 30rem at 90% 100%, rgba(20,184,166,0.18), transparent 60%)",
          }}
        />
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 opacity-[0.06]"
          style={{
            backgroundImage:
              "linear-gradient(rgba(255,255,255,.6) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.6) 1px, transparent 1px)",
            backgroundSize: "44px 44px",
          }}
        />

        <div className="relative flex items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-400 to-teal-600 text-sm font-black tracking-tight text-slate-950 shadow-lg shadow-emerald-950/40">
            {brandMark(companyName)}
          </span>
          <span className="leading-tight">
            <span className="block max-w-[220px] truncate text-sm font-semibold text-white">
              {companyName}
            </span>
            <span className="block text-[11px] text-slate-400">Manufacturing stock</span>
          </span>
        </div>

        <div className="relative max-w-md">
          <h2 className="text-3xl font-semibold leading-tight text-white">
            From raw material to dispatch, in one place.
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-slate-400">
            Track PET material by type and micron, see how many pieces a weight will make, and know
            exactly what is in stock — on your phone or computer.
          </p>

          <ul className="mt-8 space-y-3 text-sm text-slate-300">
            {[
              "Material in: RPET, MPET, APET and custom types",
              "Production with live piece calculation and wastage",
              "Dispatch records for sale and wholesale",
              "Live stock and a dashboard that adds up",
            ].map((item) => (
              <li key={item} className="flex items-start gap-3">
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-400/30">
                  <svg viewBox="0 0 20 20" className="h-3 w-3" fill="currentColor" aria-hidden>
                    <path
                      fillRule="evenodd"
                      d="M16.7 5.3a1 1 0 0 1 0 1.4l-7.5 7.5a1 1 0 0 1-1.4 0l-3.5-3.5a1 1 0 1 1 1.4-1.4l2.8 2.8 6.8-6.8a1 1 0 0 1 1.4 0Z"
                      clipRule="evenodd"
                    />
                  </svg>
                </span>
                {item}
              </li>
            ))}
          </ul>
        </div>

        <p className="relative text-xs text-slate-500">
          Private — only family accounts with a password can sign in.
        </p>
      </div>

      {/* Form panel */}
      <div className="flex items-center justify-center bg-slate-50 px-5 py-12">
        <div className="w-full max-w-sm">
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-400 to-teal-600 text-sm font-black text-slate-950">
              {brandMark(companyName)}
            </span>
            <span className="leading-tight">
              <span className="block max-w-[200px] truncate text-sm font-semibold text-slate-900">
                {companyName}
              </span>
              <span className="block text-[11px] text-slate-500">Manufacturing stock</span>
            </span>
          </div>

          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Welcome back</h1>
          <p className="mt-1 text-sm text-slate-500">Sign in to continue to your inventory.</p>

          {message && (
            <div
              role="alert"
              className="mt-6 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-3 text-sm text-rose-700"
            >
              {message}
            </div>
          )}

          <form action={loginAction} className="mt-6 space-y-4">
            <div>
              <label htmlFor="email" className="label">
                Email
              </label>
              <input
                id="email"
                name="email"
                type="email"
                required
                autoComplete="username"
                autoFocus
                placeholder="you@example.com"
                className="field mt-1.5"
              />
            </div>

            <div>
              <label htmlFor="password" className="label">
                Password
              </label>
              <input
                id="password"
                name="password"
                type="password"
                required
                autoComplete="current-password"
                placeholder="••••••••"
                className="field mt-1.5"
              />
            </div>

            <button type="submit" className="btn-primary w-full">
              Sign in
            </button>
          </form>

          <p className="mt-6 text-center text-xs text-slate-500">
            Accounts are created by the admin. Forgot your password? Ask the admin to reset it.
          </p>
        </div>
      </div>
    </div>
  );
}
