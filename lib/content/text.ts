import type { RichTextDoc, RichTextNode } from "@/lib/types";

const BLOCK_TYPES = new Set([
  "paragraph",
  "heading",
  "blockquote",
  "listItem",
  "codeBlock",
  "figure",
  "pullquote",
  "tableRow",
]);

/** Plain text extraction used for search, reading time and social fallbacks. */
export function docToPlainText(doc: RichTextDoc | null | undefined): string {
  if (!doc?.content) return "";
  const parts: string[] = [];

  const walk = (node: RichTextNode) => {
    if (node.type === "text" && node.text) {
      parts.push(node.text);
      return;
    }
    if (node.type === "stats") {
      const items = (node.attrs?.items ?? []) as { value?: string; label?: string }[];
      for (const item of items) parts.push(`${item.value ?? ""} ${item.label ?? ""}`.trim());
      return;
    }
    if (node.type === "embed") {
      if (typeof node.attrs?.title === "string") parts.push(node.attrs.title);
      if (typeof node.attrs?.caption === "string") parts.push(node.attrs.caption);
      return;
    }
    if (node.type === "figure") {
      if (typeof node.attrs?.caption === "string") parts.push(node.attrs.caption);
      if (typeof node.attrs?.credit === "string") parts.push(node.attrs.credit);
      return;
    }
    if (node.content) node.content.forEach(walk);
    if (BLOCK_TYPES.has(node.type)) parts.push("\n");
  };

  doc.content.forEach(walk);
  return parts
    .join(" ")
    .replace(/[ \t]+/g, " ")
    .replace(/\s*\n\s*/g, "\n")
    .trim();
}

export function countWords(text: string): number {
  const words = text.trim().match(/[\p{L}\p{N}’'-]+/gu);
  return words ? words.length : 0;
}

/** ~210 words per minute, rounded up, never below one minute. */
export function readingMinutes(doc: RichTextDoc | null | undefined): number {
  const words = countWords(docToPlainText(doc));
  return Math.max(1, Math.min(120, Math.ceil(words / 210)));
}

/** A short, sentence-aware summary used for meta descriptions. */
export function summarise(text: string, maxLength = 160): string {
  const single = text.replace(/\s+/g, " ").trim();
  if (single.length <= maxLength) return single;
  const slice = single.slice(0, maxLength);
  const boundary = Math.max(slice.lastIndexOf(". "), slice.lastIndexOf(". "));
  if (boundary > maxLength * 0.55) return slice.slice(0, boundary + 1).trim();
  const lastSpace = slice.lastIndexOf(" ");
  return `${slice.slice(0, lastSpace > 0 ? lastSpace : maxLength).trimEnd()}…`;
}

export function excerptFromDoc(doc: RichTextDoc, maxLength = 160): string {
  return summarise(docToPlainText(doc), maxLength);
}
