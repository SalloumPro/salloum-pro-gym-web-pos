import Image from "next/image";
import { Suspense } from "react";
import {
  IconBolt,
  IconDumbbell,
  IconPulse,
  IconReceipt,
  IconReport,
  IconUsers,
} from "@/components/icons";
import { ThemeToggle } from "@/components/theme-toggle";
import { LoginForm } from "./login-form";

export const dynamic = "force-dynamic";

const highlights = [
  { icon: IconUsers, label: "Members", detail: "Profiles & balances" },
  { icon: IconPulse, label: "Subscriptions", detail: "Live expiry tracking" },
  { icon: IconReceipt, label: "Point of sale", detail: "Fast checkout" },
  { icon: IconReport, label: "Reports", detail: "A4 print & PDF" },
];

export default function LoginPage() {
  const year = new Date().getFullYear();

  return (
    <main className="relative flex min-h-dvh w-full overflow-hidden">
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
        <div className="animate-orb absolute -left-32 -top-32 h-[520px] w-[520px] rounded-full bg-[#2f6bff]/30 blur-[120px]" />
        <div
          className="animate-orb absolute -bottom-40 right-[-10%] h-[560px] w-[560px] rounded-full bg-[#22d3ee]/20 blur-[130px]"
          style={{ animationDelay: "-6s" }}
        />
      </div>

      <div className="absolute right-4 top-4 z-10 sm:right-6 sm:top-6">
        <ThemeToggle />
      </div>

      {/* Hero */}
      <section className="relative hidden flex-1 flex-col justify-between p-10 lg:flex xl:p-14">
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center overflow-hidden rounded-xl bg-white p-1.5 shadow-glow">
            <Image
              src="/brand/salloum-pro-icon.png"
              alt="Salloum PRO"
              width={64}
              height={64}
              priority
              className="h-full w-full object-contain"
            />
          </div>
          <p className="font-[family-name:var(--font-display)] text-xl font-semibold tracking-tight">
            Salloum <span className="text-gradient">PRO</span>
          </p>
        </div>

        <div className="max-w-xl">
          <span className="inline-flex items-center gap-2 rounded-full border border-[var(--line)] bg-[var(--surface)]/60 px-3 py-1 text-xs font-medium text-[var(--ink-muted)] backdrop-blur">
            <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent)] shadow-[0_0_10px_var(--accent)]" />
            Sport Clubs Management System
          </span>
          <h1 className="mt-6 font-[family-name:var(--font-display)] text-5xl font-semibold leading-[1.05] tracking-tight xl:text-6xl">
            Run your club at the
            <br />
            <span className="text-gradient">speed of performance.</span>
          </h1>
          <p className="mt-5 max-w-md text-base leading-relaxed text-[var(--ink-muted)]">
            Members, memberships, point of sale, and accounting — unified in one
            intelligent workspace built for modern gyms.
          </p>

          <div className="mt-10 grid max-w-lg grid-cols-2 gap-3">
            {highlights.map(({ icon: Icon, label, detail }) => (
              <div
                key={label}
                className="group flex items-center gap-3 rounded-2xl border border-[var(--line)] bg-[var(--surface)]/50 p-3 backdrop-blur transition hover:border-[var(--brand)]/50"
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--brand-soft)] text-[var(--brand)] transition group-hover:bg-gradient-brand group-hover:text-white">
                  <Icon className="h-5 w-5" />
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-semibold">{label}</span>
                  <span className="block truncate text-xs text-[var(--ink-muted)]">{detail}</span>
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-6 text-xs text-[var(--ink-faint)]">
          <span className="inline-flex items-center gap-2">
            <IconBolt className="h-4 w-4 text-[var(--accent)]" />
            Real-time operations
          </span>
          <span className="inline-flex items-center gap-2">
            <IconDumbbell className="h-4 w-4 text-[var(--accent)]" />
            Built for gyms
          </span>
        </div>
      </section>

      {/* Sign in */}
      <section className="relative flex w-full flex-col items-center justify-center px-4 py-10 sm:px-6 lg:w-[520px] lg:shrink-0 xl:w-[580px]">
        <div className="w-full max-w-md">
          <div className="mb-8 flex flex-col items-center text-center lg:hidden">
            <div className="flex h-16 w-16 items-center justify-center overflow-hidden rounded-2xl bg-white p-2 shadow-glow">
              <Image
                src="/brand/salloum-pro-icon.png"
                alt="Salloum PRO"
                width={80}
                height={80}
                priority
                className="h-full w-full object-contain"
              />
            </div>
            <p className="mt-4 font-[family-name:var(--font-display)] text-2xl font-semibold tracking-tight">
              Salloum <span className="text-gradient">PRO</span>
            </p>
          </div>

          <div className="relative">
            <div
              className="absolute -inset-px rounded-[28px] bg-gradient-to-b from-[var(--brand)]/50 via-[var(--line)] to-[var(--accent)]/30"
              aria-hidden
            />
            <div className="glass shadow-pop relative rounded-[27px] px-6 py-8 sm:px-9 sm:py-10">
              <div className="mb-7">
                <h2 className="font-[family-name:var(--font-display)] text-2xl font-semibold tracking-tight sm:text-3xl">
                  Welcome back
                </h2>
                <p className="mt-1.5 text-sm text-[var(--ink-muted)]">
                  Sign in to your club workspace.
                </p>
              </div>

              <Suspense fallback={<p className="text-sm text-[var(--ink-muted)]">Loading…</p>}>
                <LoginForm />
              </Suspense>
            </div>
          </div>

          <p className="mt-8 text-center text-xs text-[var(--ink-faint)]">
            © {year} Salloum Pro. All rights reserved.
          </p>
        </div>
      </section>
    </main>
  );
}
