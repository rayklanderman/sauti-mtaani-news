import type { Metadata } from "next";
import Link from "next/link";

import { AdminShell } from "@/components/admin/admin-shell";
import { requireUser } from "@/lib/auth/session";

export const metadata: Metadata = {
  title: { default: "Publishing Studio", template: "%s | Publishing Studio" },
  robots: { index: false, follow: false },
};

const SECTIONS = [
  { href: "/publishing/research", label: "Research" },
  { href: "/publishing/articles", label: "Articles" },
  { href: "/publishing/media", label: "Media" },
  { href: "/publishing/seo", label: "SEO" },
  { href: "/publishing/settings", label: "Settings" },
];

export default async function PublishingLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  return (
    <AdminShell user={user}>
      <div className="mb-5 border-b border-rule pb-3">
        <p className="kicker">Sauti Mtaani Publishing Studio</p>
        <nav aria-label="Publishing Studio" className="mt-2 flex flex-wrap gap-1">
          {SECTIONS.map((section) => (
            <Link
              key={section.href}
              href={section.href}
              className="border border-rule bg-white px-3 py-1.5 text-[12px] font-semibold text-navy hover:border-orange hover:text-orange-ink"
            >
              {section.label}
            </Link>
          ))}
          <Link href="/admin/articles/new" className="border border-navy bg-navy px-3 py-1.5 text-[12px] font-semibold text-white hover:bg-navy-800">
            New article manually
          </Link>
        </nav>
      </div>
      {children}
    </AdminShell>
  );
}
