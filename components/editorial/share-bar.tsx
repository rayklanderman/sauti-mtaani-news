"use client";

import { useState } from "react";
import { Check, Clipboard, MessageCircle, Printer } from "lucide-react";

type ShareProps = { url: string; title: string };

export default function ShareBar({ url, title }: ShareProps) {
  const [copied, setCopied] = useState(false);
  const u = encodeURIComponent(url);
  const t = encodeURIComponent(title);

  const copyLink = () => {
    if (navigator.clipboard) {
      void navigator.clipboard.writeText(url).then(() => setCopied(true));
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-2 border-y border-rule py-2.5">
      <span className="mr-1 text-[10px] font-bold uppercase tracking-[0.14em] text-ink-faint">Share</span>
      <a
        href={"https://wa.me/?text=" + t + "%20" + u}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-1.5 border border-rule px-2.5 py-1.5 text-[11px] font-semibold text-navy hover:border-navy hover:bg-cream"
      >
        <MessageCircle className="size-3.5" aria-hidden="true" /> WhatsApp
      </a>
      <a
        href={"https://www.facebook.com/sharer/sharer.php?u=" + u}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-1.5 border border-rule px-2.5 py-1.5 text-[11px] font-semibold text-navy hover:border-navy hover:bg-cream"
      >
        <MessageCircle className="size-3.5" aria-hidden="true" /> Facebook
      </a>
      <a
        href={"https://twitter.com/intent/tweet?url=" + u + "&text=" + t}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-1.5 border border-rule px-2.5 py-1.5 text-[11px] font-semibold text-navy hover:border-navy hover:bg-cream"
      >
        X
      </a>
      <button
        type="button"
        onClick={copyLink}
        className="inline-flex items-center gap-1.5 border border-rule px-2.5 py-1.5 text-[11px] font-semibold text-navy hover:border-navy hover:bg-cream"
      >
        {copied ? <Check className="size-3.5" aria-hidden="true" /> : <Clipboard className="size-3.5" aria-hidden="true" />}
        {copied ? "Copied" : "Copy link"}
      </button>
      <button
        type="button"
        onClick={() => window.print()}
        className="ml-auto inline-flex items-center gap-1.5 px-1 py-1.5 text-[11px] font-semibold text-ink-muted hover:text-navy"
      >
        <Printer className="size-3.5" aria-hidden="true" /> Print
      </button>
    </div>
  );
}
