import { docToHtml } from "@/lib/content/html";
import { docToPlainText, readingMinutes, summarise } from "@/lib/content/text";
import type { RichTextDoc } from "@/lib/types";

export interface DerivedContent {
  contentHtml: string;
  plainText: string;
  readingMinutes: number;
}

export function deriveContent(doc: RichTextDoc): DerivedContent {
  const plainText = docToPlainText(doc);
  return {
    contentHtml: docToHtml(doc),
    plainText,
    readingMinutes: readingMinutes(doc),
  };
}

export function metaDescription(standfirst: string | null, plainText: string, fallback: string): string {
  const source = standfirst?.trim() || summarise(plainText, 200) || fallback;
  return summarise(source, 200);
}

export function normaliseSlug(input: string): string {
  return input
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 110);
}
