"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { logoutAction } from "@/lib/auth/actions";
import { brandMark, initials } from "@/lib/format";

type NavUser = {
  name: string;
  email: string;
  role: string;
};

type NavItem = {
  href: string;
  label: string;
  icon: IconName;
  soon?: boolean;
  adminOnly?: boolean;
};

type IconName =
  | "dashboard"
  | "material"
  | "products"
  | "production"
  | "calculators"
  | "dispatch"
  | "inventory"
  | "reports"
  | "users"
  | "settings"
  | "account"
  | "logout";

const SECTIONS: { title: string; items: NavItem[] }[] = [
  {
    title: "Overview",
    items: [
      { href: "/dashboard", label: "Dashboard", icon: "dashboard" },
      { href: "/inventory", label: "Inventory", icon: "inventory" },
      { href: "/reports", label: "Reports", icon: "reports" },
    ],
  },
  {
    title: "Operations",
    items: [
      { href: "/material-in", label: "Material In", icon: "material" },
      { href: "/suppliers", label: "Suppliers", icon: "users" },
      { href: "/products", label: "Products", icon: "products" },
      { href: "/production", label: "Production", icon: "production" },
      { href: "/dispatch", label: "Dispatch", icon: "dispatch" },
      { href: "/calculators", label: "Calculators", icon: "calculators" },
    ],
  },
  {
    title: "Admin",
    items: [
      { href: "/users", label: "Users", icon: "users", adminOnly: true },
      { href: "/settings", label: "Settings", icon: "settings", adminOnly: true },
    ],
  },
];

function Icon({ name, className = "h-5 w-5" }: { name: IconName; className?: string }) {
  const common = {
    className,
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.7,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    viewBox: "0 0 24 24",
    "aria-hidden": true,
  };

  switch (name) {
    case "dashboard":
      return (
        <svg {...common}>
          <rect x="3" y="3" width="7" height="7" rx="1.5" />
          <rect x="14" y="3" width="7" height="7" rx="1.5" />
          <rect x="3" y="14" width="7" height="7" rx="1.5" />
          <rect x="14" y="14" width="7" height="7" rx="1.5" />
        </svg>
      );
    case "material":
      return (
        <svg {...common}>
          <path d="M12 3v12" />
          <path d="m7 10 5 5 5-5" />
          <path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" />
        </svg>
      );
    case "products":
      return (
        <svg {...common}>
          <path d="m21 8-9-5-9 5 9 5 9-5Z" />
          <path d="M3 8v8l9 5 9-5V8" />
          <path d="M12 13v8" />
        </svg>
      );
    case "production":
    case "settings":
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="3.2" />
          <path d="M12 2.5v3M12 18.5v3M4.3 4.3l2.1 2.1M17.6 17.6l2.1 2.1M2.5 12h3M18.5 12h3M4.3 19.7l2.1-2.1M17.6 6.4l2.1-2.1" />
        </svg>
      );
    case "calculators":
      return (
        <svg {...common}>
          <rect x="4" y="3" width="16" height="18" rx="2" />
          <path d="M8 7h8M8 11h.01M12 11h.01M16 11h.01M8 15h.01M12 15h.01M16 15h.01M8 19h.01M12 19h.01M16 19h.01" />
        </svg>
      );
    case "dispatch":
      return (
        <svg {...common}>
          <path d="M12 21V9" />
          <path d="m7 14 5-5 5 5" />
          <path d="M4 7V5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v2" />
        </svg>
      );
    case "inventory":
      return (
        <svg {...common}>
          <rect x="3" y="4" width="18" height="4" rx="1" />
          <path d="M5 8v11a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8" />
          <path d="M10 12h4" />
        </svg>
      );
    case "reports":
      return (
        <svg {...common}>
          <path d="M3 3v18h18" />
          <path d="M7 16v-4M12 16V7M17 16v-6" />
        </svg>
      );
    case "users":
      return (
        <svg {...common}>
          <circle cx="9" cy="8" r="3.2" />
          <path d="M3.5 20a5.5 5.5 0 0 1 11 0" />
          <path d="M16 5.2a3 3 0 0 1 0 5.6" />
          <path d="M17.5 14.5A5.5 5.5 0 0 1 20.5 20" />
        </svg>
      );
    case "account":
      return (
        <svg {...common}>
          <circle cx="12" cy="8" r="4" />
          <path d="M4 21a8 8 0 0 1 16 0" />
        </svg>
      );
    case "logout":
      return (
        <svg {...common}>
          <path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4" />
          <path d="m10 17 5-5-5-5" />
          <path d="M15 12H3" />
        </svg>
      );
  }
}

function isActive(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

function visibleSections(role: string) {
  return SECTIONS.map((section) => ({
    ...section,
    items: section.items.filter((item) => !item.adminOnly || role === "admin"),
  })).filter((section) => section.items.length > 0);
}

function Brand({ name, compact = false }: { name: string; compact?: boolean }) {
  return (
    <Link href="/dashboard" className="flex items-center gap-3">
      <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-400 to-teal-600 text-sm font-black tracking-tight text-slate-950 shadow-lg shadow-emerald-950/30">
        {brandMark(name)}
      </span>
      {!compact && (
        <span className="leading-tight">
          <span className="block max-w-[150px] truncate text-sm font-semibold text-white">{name}</span>
          <span className="block text-[11px] text-slate-400">Manufacturing stock</span>
        </span>
      )}
    </Link>
  );
}

function Avatar({ name, className = "h-9 w-9" }: { name: string; className?: string }) {
  return (
    <span
      className={`flex shrink-0 items-center justify-center rounded-full bg-emerald-500/15 text-xs font-semibold uppercase text-emerald-300 ring-1 ring-emerald-400/30 ${className}`}
    >
      {initials(name)}
    </span>
  );
}

export function AppNav({ user, appName }: { user: NavUser; appName: string }) {
  const pathname = usePathname();
  const sections = visibleSections(user.role);

  return (
    <>
      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r border-white/5 bg-slate-950 md:flex">
        <div className="px-5 py-5">
          <Brand name={appName} />
        </div>

        <nav className="flex-1 space-y-6 overflow-y-auto px-3 pb-4">
          {sections.map((section) => (
            <div key={section.title}>
              <p className="px-3 pb-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">
                {section.title}
              </p>
              <ul className="space-y-1">
                {section.items.map((item) =>
                  item.soon ? (
                    <li key={item.href}>
                      <div className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm text-slate-500">
                        <Icon name={item.icon} />
                        <span>{item.label}</span>
                        <span className="ml-auto rounded-full bg-white/5 px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide text-slate-500">
                          Soon
                        </span>
                      </div>
                    </li>
                  ) : (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition ${
                          isActive(pathname, item.href)
                            ? "bg-emerald-500/15 font-medium text-emerald-300 ring-1 ring-inset ring-emerald-400/20"
                            : "text-slate-400 hover:bg-white/5 hover:text-white"
                        }`}
                      >
                        <Icon name={item.icon} />
                        <span>{item.label}</span>
                      </Link>
                    </li>
                  ),
                )}
              </ul>
            </div>
          ))}
        </nav>

        <div className="border-t border-white/10 p-3">
          <Link
            href="/account"
            className="flex items-center gap-3 rounded-lg p-2 transition hover:bg-white/5"
          >
            <Avatar name={user.name} />
            <span className="min-w-0 leading-tight">
              <span className="block truncate text-sm font-medium text-white">{user.name}</span>
              <span className="block text-xs capitalize text-slate-400">{user.role}</span>
            </span>
          </Link>
          <form action={logoutAction}>
            <button
              type="submit"
              className="mt-1 flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm text-slate-400 transition hover:bg-white/5 hover:text-white"
            >
              <Icon name="logout" />
              Sign out
            </button>
          </form>
        </div>
      </aside>

      {/* Mobile header + scrollable nav */}
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur md:hidden">
        <div className="flex items-center gap-3 px-4 py-3">
          <Link href="/dashboard" className="flex items-center gap-2">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-to-br from-emerald-400 to-teal-600 text-xs font-black text-slate-950">
              {brandMark(appName)}
            </span>
            <span className="max-w-[160px] truncate text-sm font-semibold text-slate-900">
              {appName}
            </span>
          </Link>
          <div className="ml-auto flex items-center gap-1">
            <Link
              href="/account"
              className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm text-slate-600 hover:bg-slate-100"
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-[11px] font-semibold uppercase text-slate-600">
                {initials(user.name)}
              </span>
            </Link>
            <form action={logoutAction}>
              <button
                type="submit"
                aria-label="Sign out"
                className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              >
                <Icon name="logout" />
              </button>
            </form>
          </div>
        </div>
        <nav className="flex gap-1 overflow-x-auto px-2 pb-2">
          {sections.flatMap((section) =>
            section.items.map((item) =>
              item.soon ? (
                <span
                  key={item.href}
                  className="flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs text-slate-400"
                >
                  <Icon name={item.icon} className="h-4 w-4" />
                  {item.label}
                </span>
              ) : (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs transition ${
                    isActive(pathname, item.href)
                      ? "bg-emerald-50 font-medium text-emerald-700 ring-1 ring-inset ring-emerald-200"
                      : "text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  <Icon name={item.icon} className="h-4 w-4" />
                  {item.label}
                </Link>
              ),
            ),
          )}
        </nav>
      </header>
    </>
  );
}
