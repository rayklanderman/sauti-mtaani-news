import Link from "next/link";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

export function Badge({
  children,
  tone = "navy",
  className,
}: {
  children: ReactNode;
  tone?: "navy" | "orange" | "cream" | "green" | "amber" | "red" | "grey";
  className?: string;
}) {
  const tones: Record<string, string> = {
    navy: "bg-navy text-white",
    orange: "bg-orange text-white",
    cream: "bg-cream text-navy border border-rule",
    green: "bg-emerald-50 text-emerald-800 border border-emerald-200",
    amber: "bg-amber-50 text-amber-800 border border-amber-200",
    red: "bg-red-50 text-red-700 border border-red-200",
    grey: "bg-neutral-100 text-ink-muted border border-rule",
  };
  return (
    <span
      className={cn(
        "inline-flex items-center px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.1em]",
        tones[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

export function Alert({
  tone = "info",
  title,
  children,
}: {
  tone?: "info" | "error" | "success" | "warning";
  title?: string;
  children?: ReactNode;
}) {
  const tones = {
    info: "border-navy/25 bg-cream text-navy",
    error: "border-red-300 bg-red-50 text-red-800",
    success: "border-emerald-300 bg-emerald-50 text-emerald-900",
    warning: "border-amber-300 bg-amber-50 text-amber-900",
  };
  return (
    <div role={tone === "error" ? "alert" : "status"} className={cn("border-l-4 px-4 py-3 text-sm leading-6", tones[tone])}>
      {title && <p className="mb-1 font-semibold">{title}</p>}
      {children}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="border border-dashed border-rule-strong bg-cream/40 px-6 py-14 text-center">
      <p className="font-serif text-xl text-navy">{title}</p>
      {description && <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-ink-muted">{description}</p>}
      {action && <div className="mt-5 flex justify-center">{action}</div>}
    </div>
  );
}

export function Pagination({
  page,
  totalPages,
  basePath,
  query = {},
}: {
  page: number;
  totalPages: number;
  basePath: string;
  query?: Record<string, string | undefined>;
}) {
  if (totalPages <= 1) return null;

  const href = (target: number) => {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(query)) if (value) params.set(key, value);
    if (target > 1) params.set("page", String(target));
    const search = params.toString();
    return search ? `${basePath}?${search}` : basePath;
  };

  return (
    <nav aria-label="Pagination" className="mt-10 flex items-center justify-between border-t border-rule pt-6">
      {page > 1 ? (
        <Link href={href(page - 1)} className="text-sm font-semibold text-navy hover:text-orange-ink">
          ← Previous
        </Link>
      ) : (
        <span className="text-sm text-ink-faint">Previous</span>
      )}
      <span className="text-xs uppercase tracking-[0.12em] text-ink-muted">
        Page {page} of {totalPages}
      </span>
      {page < totalPages ? (
        <Link href={href(page + 1)} className="text-sm font-semibold text-navy hover:text-orange-ink">
          Next →
        </Link>
      ) : (
        <span className="text-sm text-ink-faint">Next</span>
      )}
    </nav>
  );
}

export function Field({
  label,
  htmlFor,
  hint,
  error,
  children,
  className,
}: {
  label: string;
  htmlFor?: string;
  hint?: string;
  error?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={className}>
      <label className="label" htmlFor={htmlFor}>
        {label}
      </label>
      {children}
      {hint && !error && <p className="help">{hint}</p>}
      {error && <p className="error-text">{error}</p>}
    </div>
  );
}
