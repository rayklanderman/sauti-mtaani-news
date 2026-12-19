"use client";

import { useState } from "react";

export function SourcePrompt() {
  const [links, setLinks] = useState<string[]>([]);
  return (
    <>
      <label htmlFor="instruction" className="text-[14px] font-semibold text-navy">What should we cover?</label>
      <textarea
        id="instruction" name="instruction" required minLength={3} maxLength={4000} rows={4}
        placeholder="Paste a source link or describe the story you want to cover"
        onInput={(event) => setLinks([...new Set(event.currentTarget.value.match(/https?:\/\/[^\s<>()]+/gi) ?? [])])}
        className="mt-2 w-full resize-y border border-rule bg-cream/40 px-3 py-3 text-[15px] leading-6 text-navy focus:border-orange focus:outline-none focus:ring-1 focus:ring-orange"
      />
      {links.length > 0 && (
        <ul aria-label="Submitted source links" className="mt-2 grid gap-2 sm:grid-cols-2">
          {links.slice(0, 8).map((url) => <li key={url} className="min-w-0 break-all border border-rule bg-white px-2 py-1 text-[12px] text-ink-muted">{url}</li>)}
        </ul>
      )}
    </>
  );
}
