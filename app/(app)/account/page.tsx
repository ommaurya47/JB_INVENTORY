import type { Metadata } from "next";
import { changePasswordAction } from "@/app/(app)/account/actions";
import { requireUser } from "@/lib/auth/guard";

export const metadata: Metadata = { title: "Account" };

export default async function AccountPage({
  searchParams,
}: {
  searchParams: Promise<{ ok?: string; error?: string }>;
}) {
  const user = await requireUser();
  const { ok, error } = await searchParams;

  return (
    <div className="space-y-8">
      <header>
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-emerald-700">Account</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900 md:text-3xl">
          Your account
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Your profile and password. Every family member should sign in with their own account.
        </p>
      </header>

      {ok === "1" && (
        <div
          role="status"
          className="rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-3 text-sm text-emerald-800"
        >
          Password changed. Other devices have been signed out.
        </div>
      )}

      {typeof error === "string" && error && (
        <div
          role="alert"
          className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-3 text-sm text-rose-700"
        >
          {error.slice(0, 200)}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[0.9fr_1.1fr]">
        <section className="card h-fit p-6">
          <h2 className="text-base font-semibold text-slate-900">Profile</h2>
          <dl className="mt-5 space-y-4 text-sm">
            <div>
              <dt className="text-xs font-medium uppercase tracking-wide text-slate-400">Name</dt>
              <dd className="mt-1 font-medium text-slate-900">{user.name}</dd>
            </div>
            <div>
              <dt className="text-xs font-medium uppercase tracking-wide text-slate-400">Email</dt>
              <dd className="mt-1 text-slate-700">{user.email}</dd>
            </div>
            <div>
              <dt className="text-xs font-medium uppercase tracking-wide text-slate-400">Role</dt>
              <dd className="mt-1">
                <span className="inline-flex rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium capitalize text-slate-700">
                  {user.role}
                </span>
              </dd>
            </div>
          </dl>
        </section>

        <section className="card p-6">
          <h2 className="text-base font-semibold text-slate-900">Change password</h2>
          <p className="mt-1 text-xs text-slate-500">
            Use at least 8 characters. Signing out other devices keeps your account safe.
          </p>

          <form action={changePasswordAction} className="mt-5 space-y-4">
            <div>
              <label htmlFor="currentPassword" className="label">
                Current password
              </label>
              <input
                id="currentPassword"
                name="currentPassword"
                type="password"
                required
                autoComplete="current-password"
                className="field mt-1.5"
              />
            </div>

            <div>
              <label htmlFor="newPassword" className="label">
                New password
              </label>
              <input
                id="newPassword"
                name="newPassword"
                type="password"
                required
                minLength={8}
                autoComplete="new-password"
                className="field mt-1.5"
              />
            </div>

            <div>
              <label htmlFor="confirmPassword" className="label">
                Repeat new password
              </label>
              <input
                id="confirmPassword"
                name="confirmPassword"
                type="password"
                required
                minLength={8}
                autoComplete="new-password"
                className="field mt-1.5"
              />
            </div>

            <button type="submit" className="btn-primary">
              Update password
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}
