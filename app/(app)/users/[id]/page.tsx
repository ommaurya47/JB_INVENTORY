import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ConfirmSubmitButton } from "@/components/confirm-submit";
import { requireAdmin } from "@/lib/auth/guard";
import { formatDate, initials } from "@/lib/format";
import { getUserActivity, getUserById } from "@/lib/services/users";
import {
  deleteUserAction,
  resetUserPasswordAction,
  updateUserAction,
} from "../actions";

export const metadata: Metadata = { title: "Manage user" };

type Params = { id: string };
type SearchParams = Record<string, string | string[] | undefined>;

function first(value: string | string[] | undefined): string {
  if (typeof value === "string") return value;
  if (Array.isArray(value)) return value[0] ?? "";
  return "";
}

export default async function ManageUserPage({
  params,
  searchParams,
}: {
  params: Promise<Params>;
  searchParams: Promise<SearchParams>;
}) {
  const current = await requireAdmin();
  const { id: rawId } = await params;
  const id = Number(rawId);
  if (!Number.isInteger(id) || id <= 0) notFound();

  const user = await getUserById(id);
  if (!user) notFound();

  const query = await searchParams;
  const ok = first(query.ok);
  const error = first(query.error);
  const activity = await getUserActivity(user.id);
  const isSelf = user.id === current.id;

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-emerald-700">Admin</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900 md:text-3xl">
            {user.name}
          </h1>
          <p className="mt-1 text-sm text-slate-500">{user.email}</p>
        </div>
        <Link href="/users" className="btn-secondary shrink-0">
          Back to users
        </Link>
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
          <h2 className="text-base font-semibold text-slate-900">Account details</h2>
          <p className="mt-1 text-xs text-slate-500">
            Changes apply immediately. Deactivating an account signs out every device.
          </p>

          <form action={updateUserAction} className="mt-5 space-y-4">
            <input type="hidden" name="id" value={user.id} />

            <div>
              <label htmlFor="name" className="label">
                Name
              </label>
              <input
                id="name"
                name="name"
                type="text"
                required
                maxLength={80}
                defaultValue={user.name}
                className="field mt-1.5"
              />
            </div>

            <div>
              <label htmlFor="email" className="label">
                Email
              </label>
              <input
                id="email"
                name="email"
                type="email"
                required
                maxLength={200}
                defaultValue={user.email}
                className="field mt-1.5"
              />
            </div>

            <div>
              <label htmlFor="role" className="label">
                Role
              </label>
              {isSelf ? (
                <>
                  <select id="role" className="field mt-1.5" disabled defaultValue={user.role}>
                    <option value="admin">Admin</option>
                    <option value="member">Member</option>
                  </select>
                  <input type="hidden" name="role" value={user.role} />
                  <p className="mt-1 text-xs text-slate-500">
                    You cannot change your own role. Ask another admin if it needs to change.
                  </p>
                </>
              ) : (
                <select id="role" name="role" defaultValue={user.role} className="field mt-1.5">
                  <option value="member">Member — inventory, production, dispatch, reports</option>
                  <option value="admin">Admin — everything, including users and settings</option>
                </select>
              )}
            </div>

            {isSelf ? (
              <>
                <input type="hidden" name="active" value="true" />
                <p className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-500">
                  You are signed in as this account, so it stays active.
                </p>
              </>
            ) : (
              <label className="flex items-start gap-3 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-3">
                <input
                  type="checkbox"
                  name="active"
                  defaultChecked={user.active}
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                />
                <span>
                  <span className="block text-sm font-medium text-slate-900">Account is active</span>
                  <span className="block text-xs text-slate-500">
                    Uncheck to block sign-in. Past records are kept.
                  </span>
                </span>
              </label>
            )}

            <button type="submit" className="btn-primary">
              Save changes
            </button>
          </form>
        </section>

        <div className="space-y-6">
          <section className="card p-6">
            <h2 className="text-base font-semibold text-slate-900">Account activity</h2>
            <dl className="mt-4 space-y-3 text-sm">
              <div className="flex items-center justify-between gap-3">
                <dt className="text-slate-500">Created</dt>
                <dd className="font-medium text-slate-900">{formatDate(user.createdAt)}</dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-slate-500">Last sign-in</dt>
                <dd className="font-medium text-slate-900">
                  {user.lastLoginAt ? formatDate(user.lastLoginAt) : "Never"}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-slate-500">Active sessions</dt>
                <dd className="font-medium text-slate-900">{user.activeSessions}</dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-slate-500">Saved records</dt>
                <dd className="font-medium text-slate-900">{activity.total}</dd>
              </div>
            </dl>
            <p className="mt-3 text-xs text-slate-400">
              {activity.receipts} receipts · {activity.productions} production runs ·{" "}
              {activity.dispatches} dispatches
            </p>
          </section>

          <section className="card p-6">
            <h2 className="text-base font-semibold text-slate-900">Reset password</h2>
            {isSelf ? (
              <>
                <p className="mt-1 text-xs text-slate-500">
                  Change your own password from the Account page. You will stay signed in on this
                  device.
                </p>
                <Link href="/account" className="btn-secondary mt-4">
                  Go to Account
                </Link>
              </>
            ) : (
              <>
                <p className="mt-1 text-xs text-slate-500">
                  Set a new password and sign the person out of every device.
                </p>
                <form action={resetUserPasswordAction} className="mt-4 space-y-4">
                  <input type="hidden" name="id" value={user.id} />
                  <div>
                    <label htmlFor="password" className="label">
                      New password
                    </label>
                    <input
                      id="password"
                      name="password"
                      type="password"
                      required
                      minLength={8}
                      maxLength={200}
                      autoComplete="new-password"
                      className="field mt-1.5"
                    />
                  </div>
                  <div>
                    <label htmlFor="confirmPassword" className="label">
                      Repeat password
                    </label>
                    <input
                      id="confirmPassword"
                      name="confirmPassword"
                      type="password"
                      required
                      minLength={8}
                      maxLength={200}
                      autoComplete="new-password"
                      className="field mt-1.5"
                    />
                  </div>
                  <button type="submit" className="btn-secondary">
                    Reset password
                  </button>
                </form>
              </>
            )}
          </section>

          {!isSelf && (
            <section className="card border-rose-200 p-6">
              <h2 className="text-base font-semibold text-slate-900">Delete account</h2>
              {activity.total > 0 ? (
                <p className="mt-1 text-xs text-slate-500">
                  This person owns {activity.total} saved records. Deactivate the account instead so
                  reports keep their history.
                </p>
              ) : (
                <>
                  <p className="mt-1 text-xs text-slate-500">
                    This account has no saved records, so it can be removed permanently.
                  </p>
                  <form action={deleteUserAction} className="mt-4">
                    <input type="hidden" name="id" value={user.id} />
                    <ConfirmSubmitButton
                      message={`Delete ${user.name}'s account? This cannot be undone.`}
                      className="inline-flex items-center justify-center rounded-lg border border-rose-300 bg-white px-4 py-2.5 text-sm font-semibold text-rose-700 transition hover:bg-rose-50"
                    >
                      Delete account
                    </ConfirmSubmitButton>
                  </form>
                </>
              )}
            </section>
          )}
        </div>
      </div>

      <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4">
        <span className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 text-xs font-semibold text-slate-600">
          {initials(user.name)}
        </span>
        <p className="text-xs text-slate-500">
          {user.active ? "This account can sign in." : "This account is blocked from signing in."}{" "}
          All changes here are limited to admins.
        </p>
      </div>
    </div>
  );
}
