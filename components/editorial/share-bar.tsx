"use client";

import { useState } from "react";
import Image from "next/image";
import { Check, Clipboard, Printer } from "lucide-react";

import { SITE } from "@/lib/site";

type ShareProps = { url: string; title: string };

const control = "inline-flex min-h-11 shrink-0 items-center gap-2 rounded-md px-2.5 text-xs font-semibold transition-colors sm:min-h-9";
const neutral = "border border-rule bg-white text-navy hover:border-navy hover:bg-cream";

export default function ShareBar({ url, title }: ShareProps) {
  const [copied, setCopied] = useState(false);
  const encodedUrl = encodeURIComponent(url);
  const encodedTitle = encodeURIComponent(title);
  const social = [
    {
      name: "WhatsApp",
      href: SITE.social.shareViaWhatsApp + "?text=" + encodedTitle + "%20" + encodedUrl,
      logo: "/brand/social/whatsapp.png",
      colours: "border border-[#a8e6c0] bg-[#e6f9ed] text-[#075638] hover:bg-[#d4f4e1]",
    },
    {
      name: "Facebook",
      href: SITE.social.shareViaFacebook + "?u=" + encodedUrl,
      logo: "/brand/social/facebook.png",
      colours: "border border-[#0866ff] bg-[#0866ff] text-white hover:border-[#0756d5] hover:bg-[#0756d5]",
    },
    {
      name: "X",
      href: SITE.social.shareViaX + "?url=" + encodedUrl + "&text=" + encodedTitle,
      logo: "/brand/social/x.png",
      colours: "min-w-11 justify-center border border-black bg-black text-white hover:border-[#292929] hover:bg-[#292929]",
    },
  ];

  function copyLink() {
    if (navigator.clipboard) {
      void navigator.clipboard.writeText(url).then(() => setCopied(true));
    }
  }

  return (
    <div role="group" aria-label="Share article" className="flex flex-wrap items-center gap-2 border-y border-rule py-2.5">
      <span aria-hidden="true" className="w-full text-[10px] font-bold uppercase tracking-[0.14em] text-ink-muted sm:mr-1 sm:w-auto">Share</span>
      {social.map(({ name, href, logo, colours }) => (
        <a
          key={name}
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={"Share on " + name}
          className={control + " " + colours}
        >
          <Image src={logo} alt="" width={20} height={20} unoptimized className="size-5 object-contain" />
          <span className={name === "X" ? "sr-only" : undefined}>{name}</span>
        </a>
      ))}
      <button type="button" onClick={copyLink} className={control + " " + neutral}>
        {copied ? <Check className="size-4" aria-hidden="true" /> : <Clipboard className="size-4" aria-hidden="true" />}
        <span aria-live="polite">{copied ? "Copied" : "Copy link"}</span>
      </button>
      <button
        type="button"
        onClick={() => window.print()}
        className={control + " ml-auto text-ink-muted hover:bg-cream hover:text-navy"}
      >
        <Printer className="size-4" aria-hidden="true" /> Print
      </button>
    </div>
  );
}
