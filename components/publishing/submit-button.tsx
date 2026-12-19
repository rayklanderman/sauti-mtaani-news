"use client";

import { useFormStatus } from "react-dom";

export function ResearchSubmitButton() {
  const { pending } = useFormStatus();
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <p role="status" className="text-[12px] text-ink-muted">
        {pending ? "Searching and checking sources, finding photos, and preparing drafts…" : "You’ll review the draft before it goes live."}
      </p>
      <button type="submit" disabled={pending} aria-busy={pending} className="btn btn-primary ml-auto">
        {pending ? "Preparing…" : "Research and draft"}
      </button>
    </div>
  );
}
