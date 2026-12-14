"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { ArrowUpRight, Menu, Search, X } from "lucide-react";

import type { Category } from "@/lib/types";

export function MobileNav({ categories }: { categories: Category[] }) {
  const [open, setOpen] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();

  useEffect(() => {
    if (!open) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };

    document.addEventListener("keydown", onKeyDown);
    document.body.style.overflow = "hidden";
    const firstLink = panelRef.current?.querySelector<HTMLElement>("a, button");
    firstLink?.focus();

    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = "";
    };
  }, [open]);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen(true)}
        aria-expanded={open}
        aria-controls="mobile-navigation"
        className="inline-flex size-10 items-center justify-center border border-rule-strong text-navy lg:hidden"
      >
        <Menu className="size-5" aria-hidden="true" />
        <span className="sr-only">Open navigation</span>
      </button>

      {open && (
        <div
          id="mobile-navigation"
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          className="fixed inset-0 z-50 flex flex-col bg-white lg:hidden"
        >
          <div className="flex items-center justify-between border-b border-rule px-4 py-3">
            <p id={titleId} className="font-serif text-lg font-semibold text-navy">
              Sections
            </p>
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                triggerRef.current?.focus();
              }}
              className="inline-flex size-10 items-center justify-center border border-rule-strong text-navy"
            >
              <X className="size-5" aria-hidden="true" />
              <span className="sr-only">Close navigation</span>
            </button>
          </div>

          <div ref={panelRef} className="flex-1 overflow-y-auto px-4 py-4">
            <Link
              href="/search"
              onClick={() => setOpen(false)}
              className="mb-4 flex items-center gap-3 border border-rule bg-cream px-4 py-3 text-sm font-medium text-navy"
            >
              <Search className="size-4" aria-hidden="true" />
              Search the newsroom
            </Link>

            <nav aria-label="All sections">
              <ul className="divide-y divide-rule">
                <li>
                  <Link
                    href="/latest"
                    onClick={() => setOpen(false)}
                    className="flex items-center justify-between py-3.5 font-serif text-lg text-navy"
                  >
                    Latest news
                  </Link>
                </li>
                {categories.map((category) => (
                  <li key={category.id}>
                    <Link
                      href={`/section/${category.slug}`}
                      onClick={() => setOpen(false)}
                      className="flex items-center justify-between py-3.5 font-serif text-lg text-navy"
                    >
                      {category.name}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>

            <div className="mt-6 border-t border-rule pt-5">
              <a
                href="https://www.sautimtaani.site"
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between bg-navy px-4 py-3 text-sm font-semibold text-white"
              >
                Visit the civic platform
                <ArrowUpRight className="size-4" aria-hidden="true" />
              </a>
              <Link
                href="/#newsletter"
                onClick={() => setOpen(false)}
                className="mt-2 flex items-center justify-between border border-rule-strong px-4 py-3 text-sm font-semibold text-navy"
              >
                Newsletter
              </Link>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
