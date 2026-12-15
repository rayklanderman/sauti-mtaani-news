import Link from "next/link";

import { LogoMark } from "@/components/brand/logo";
import { logoutAction } from "@/app/actions/auth";
import type { SessionUser } from "@/lib/types";

const NAV = [
  { href: "/admin", label: "Dashboard" },
  { href: "/publishing", label: "Publishing Studio" },
  { href: "/admin/articles", label: "Articles" },
  { href: "/admin/media", label: "Media library" },
  { href: "/admin/categories", label: "Categories" },
  { href: "/admin/tags", label: "Tags" },
  { href: "/admin/authors", label: "Authors" },
  { href: "/admin/breaking", label: "Breaking news" },
  { href: "/admin/subscribers", label: "Subscribers" },
  { href: "/admin/users", label: "Editorial users" },
  { href: "/admin/audit", label: "Audit log" },
  { href: "/admin/settings", label: "Settings" },
];

export function AdminShell({ user, children }: { user: SessionUser; children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-[#F3F1EC]">
      <header className="border-b border-white/10 bg-navy text-white">
        <div className="flex h-14 items-center justify-between px-4 sm:px-6">
          <Link href="/admin" className="flex items-center gap-2.5">
            <LogoMark className="size-8" />
            <span className="font-serif text-lg font-semibold">Sauti Mtaani News</span>
            <span className="hidden text-[10px] font-bold uppercase tracking-[0.28em] text-orange sm:inline">
              Newsroom
            </span>
          </Link>
          <div className="flex items-center gap-3 text-[12px]">
            <span className="hidden text-white/60 sm:inline">{user.displayName}</span>
            <span className="border border-white/25 px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.12em]">
              {user.role}
            </span>
            <Link href="/" className="text-white/70 underline underline-offset-4 hover:text-white">
              View site
            </Link>
            <form action={logoutAction}>
              <button type="submit" className="text-white/70 underline underline-offset-4 hover:text-white">
                Sign out
              </button>
            </form>
          </div>
        </div>
      </header>

      <div className="flex">
        <aside className="hidden w-56 shrink-0 border-r border-rule bg-white py-4 lg:block">
          <nav aria-label="Newsroom">
            <ul className="space-y-0.5 px-2">
              {NAV.map((item) => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className="block px-3 py-2 text-[13px] font-medium text-ink-muted hover:bg-cream hover:text-navy"
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
          <div className="mx-4 mt-6 border-t border-rule pt-4 text-[11px] leading-5 text-ink-faint">
            Publishing is governed by the editorial standards in <Link href="/about" className="underline">About</Link>.
          </div>
        </aside>

        <div className="min-w-0 flex-1">
          <div className="border-b border-rule bg-white px-4 py-2 lg:hidden">
            <nav className="flex gap-3 overflow-x-auto text-[12px] font-medium">
              {NAV.map((item) => (
                <Link key={item.href} href={item.href} className="whitespace-nowrap py-1 text-navy">
                  {item.label}
                </Link>
              ))}
            </nav>
          </div>
          <main className="p-4 sm:p-6 lg:p-8">{children}</main>
        </div>
      </div>
    </div>
  );
}
