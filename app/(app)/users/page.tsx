import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth/guard";
import { formatDate, initials } from "@/lib/format";
import { getUserSummary, listUsers } from "@/lib/services/users";
import { createUserAction } from "./actions";

export const metadata: Metadata = { title: "Users" };

type SearchParams = Record<string, string | string[] | undefined>;

function first(value: string | string[] | undefined): string {
  if (typeof value === "string") return value;
  if (Array.isArray(value)) return value[0] ?? "";
  return "";
}

function RoleBadge({ role }: { role: string }) {
  return (
    <span
      className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium capitalize ${
        role === "admin"
          ? "bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-200"
          : "bg-slate-100 text-slate-600"
      }`}
    >
      {role}
    </span>
  );
}

export default async function UsersPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const current = await requireAdmin();
  const params = await searchParams;
  const ok = first(params.ok);
  const error = first(params.error);

  const [users, summary] = await Promise.all([listUsers(), getUserSummary()]);

  return (
    <div className="space-y-6">
      <header>
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-emerald-700">Admin</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900 md:text-3xl">
          Users
        </h1>
        <p className="mt-1 max-w-2xl text-sm text-slate-500">
          Give every family member their own sign-in. Admins manage accounts and settings; members
          use the inventory, production, dispatch and reports screens.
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

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="card p-5">
          <p className="text-sm font-medium text-slate-500">Accounts</p>
          <p className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">{summary.total}</p>
          <p className="mt-1 text-xs text-slate-400">{summary.active} active</p>
        </div>
        <div className="card p-5">
          <p className="text-sm font-medium text-slate-500">Admins</p>
          <p className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">{summary.admins}</p>
          <p className="mt-1 text-xs text-slate-400">Can manage users and settings</p>
        </div>
        <div className="card p-5">
          <p className="text-sm font-medium text-slate-500">Members</p>
          <p className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">{summary.members}</p>
          <p className="mt-1 text-xs text-slate-400">Everyday inventory work</p>
        </div>
        <div className="card p-5">
          <p className="text-sm font-medium text-slate-500">Active sessions</p>
          <p className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">
            {users.reduce((sum, user) => sum + user.activeSessions, 0)}
          </p>
          <p className="mt-1 text-xs text-slate-400">Signed-in devices</p>
        </div>
      </section>

      <section id="add-user" className="card p-6">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Add a family account</h2>
          <p className="mt-0.5 text-xs text-slate-500">
            The person can sign in immediately with this email and password. Share the password
            privately; they can change it from Account after signing in.
          </p>
        </div>

        <form action={createUserAction} className="mt-5 grid gap-4 md:grid-cols-2">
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
              autoComplete="off"
              placeholder="e.g. Faizan"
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
              autoComplete="off"
              placeholder="name@example.com"
              className="field mt-1.5"
            />
          </div>

          <div>
            <label htmlFor="role" className="label">
              Role
            </label>
            <select id="role" name="role" defaultValue="member" className="field mt-1.5">
              <option value="member">Member — inventory, production, dispatch, reports</option>
              <option value="admin">Admin — everything, including users and settings</option>
            </select>
          </div>

          <div>
            <label htmlFor="password" className="label">
              Temporary password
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

          <div className="flex items-end">
            <button type="submit" className="btn-primary w-full md:w-auto">
              Create account
            </button>
          </div>
        </form>
      </section>

      <section className="space-y-3">
        {users.map((user) => {
          const isSelf = user.id === current.id;
          return (
            <div
              key={user.id}
              className="card flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex min-w-0 items-start gap-4">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-sm font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-200">
                  {initials(user.name)}
                </span>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-semibold text-slate-900">{user.name}</p>
                    {isSelf && (
                      <span className="rounded-full bg-slate-900 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-white">
                        You
                      </span>
                    )}
                    <RoleBadge role={user.role} />
                    {!user.active && (
                      <span className="inline-flex rounded-full bg-rose-50 px-2.5 py-0.5 text-xs font-medium text-rose-700 ring-1 ring-inset ring-rose-200">
                        Inactive
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 truncate text-sm text-slate-500">{user.email}</p>
                  <p className="mt-1 text-xs text-slate-400">
                    {user.lastLoginAt
                      ? `Last signed in ${formatDate(user.lastLoginAt)}`
                      : "Never signed in"}
                    {user.activeSessions > 0
                      ? ` · ${user.activeSessions} active session${user.activeSessions === 1 ? "" : "s"}`
                      : ""}
                  </p>
                </div>
              </div>

              <Link
                href={`/users/${user.id}`}
                className="btn-secondary shrink-0 self-start sm:self-auto"
              >
                Manage
              </Link>
            </div>
          );
        })}
      </section>
    </div>
  );
}
