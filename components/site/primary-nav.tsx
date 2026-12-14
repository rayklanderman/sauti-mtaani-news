"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import type { Category } from "@/lib/types";
import { cn } from "@/lib/utils";

export function PrimaryNav({ categories }: { categories: Category[] }) {
  const pathname = usePathname();
  const items = [
    { label: "Latest", href: "/latest" },
    ...categories
      .filter((category) => category.slug !== "latest-news")
      .map((category) => ({ label: category.name, href: `/section/${category.slug}` })),
  ];

  return (
    <nav aria-label="Sections" className="hidden min-w-0 lg:block">
      <ul className="flex items-stretch gap-0 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {items.map((item) => {
          const active = pathname === item.href || (item.href !== "/latest" && pathname.startsWith(item.href));
          return (
            <li key={item.href} className="shrink-0">
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "relative flex h-11 items-center whitespace-nowrap px-3 text-[12px] font-semibold uppercase tracking-[0.07em] transition-colors",
                  active ? "text-orange-ink" : "text-navy hover:text-orange-ink",
                )}
              >
                {item.label}
                {active && <span className="absolute inset-x-3 bottom-0 h-[3px] bg-orange" aria-hidden="true" />}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
