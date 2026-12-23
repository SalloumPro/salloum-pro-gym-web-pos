import Image from "next/image";
import Link from "next/link";
import { ThemeToggle } from "@/components/theme-toggle";
import { requireSession } from "@/lib/session";
import { redirect } from "next/navigation";
import { SignOutButton } from "@/app/app/sign-out-button";

export const dynamic = "force-dynamic";

export default async function PlatformLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await requireSession();
  if (!session.user.isPlatform) redirect("/app/home");

  return (
    <div className="min-h-dvh">
      <header className="glass sticky top-0 z-40 border-b border-[var(--glass-line)] no-print">
        <div className="flex w-full flex-col gap-3 px-3 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5 sm:py-4 lg:px-7">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-white p-1.5 shadow-glow">
              <Image
                src="/brand/salloum-pro-icon.png"
                alt="Salloum PRO"
                width={48}
                height={48}
                className="h-full w-full object-contain"
              />
            </div>
            <div className="min-w-0">
              <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[var(--ink-faint)] sm:text-[11px]">
                Platform · Salloum <span className="text-gradient">PRO</span>
              </p>
              <h1 className="truncate font-[family-name:var(--font-display)] text-lg font-semibold tracking-tight sm:text-2xl">
                Tenant accounts
              </h1>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            <Link
              href="/app/home"
              className="inline-flex min-h-10 items-center rounded-xl border border-[var(--line)] px-3 text-sm font-semibold text-[var(--brand)] transition hover:border-[var(--brand)]/50 hover:bg-[var(--brand-soft)]"
            >
              ← Back to POS
            </Link>
            <ThemeToggle />
            <SignOutButton />
          </div>
        </div>
      </header>
      <main className="animate-rise w-full px-3 py-4 sm:px-5 sm:py-6 lg:px-7">
        {children}
      </main>
    </div>
  );
}
