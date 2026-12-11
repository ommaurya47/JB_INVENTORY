import { AppNav } from "@/components/app-nav";
import { requireUser } from "@/lib/auth/guard";
import { getSettings } from "@/lib/services/settings";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const [user, settings] = await Promise.all([requireUser(), getSettings()]);

  return (
    <div className="min-h-screen bg-slate-50 md:flex">
      <AppNav
        appName={settings.companyName}
        user={{ name: user.name, email: user.email, role: user.role }}
      />
      <div className="min-w-0 flex-1">
        <main className="mx-auto w-full max-w-6xl px-4 py-6 md:px-10 md:py-10">{children}</main>
      </div>
    </div>
  );
}
