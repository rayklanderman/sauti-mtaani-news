/**
 * Imports both legacy articles into Supabase as DRAFTS and uploads their
 * photographs to the private storage bucket.
 *
 * Article 1: content/legacy-article.json (Nairobi development record)
 * Article 2: https://sauti-mtaani-news-epegjv.v2.appdeploy.ai/pap-december-2026.html
 *
 * Resumable and idempotent: deterministic media IDs (article 1 uses the
 * 10000000-... namespace, article 2 uses 11000000-...), upsert storage
 * uploads, onConflict DB upserts. Preflight checks run before any write;
 * a non-draft article aborts the run untouched. Article finalization is
 * aborted if any required photograph or derivative is missing.
 *
 * Requires SUPABASE_URL (or NEXT_PUBLIC_SUPABASE_URL) and
 * SUPABASE_SERVICE_ROLE_KEY, read from the environment or .env.local.
 * Never commit those values.
 *
 * Run: npx tsx scripts/import-article1.ts
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import * as cheerio from "cheerio";

import { deriveContent } from "@/lib/articles/derive";
import { processImage } from "@/lib/media/process";
import { storeProcessedImage } from "@/lib/media/storage";
import type { MediaAsset, RichTextDoc, RichTextNode } from "@/lib/types";

const SEED_DATE = "2026-12-09T06:00:00.000Z";
const ARTICLE1_ID = "20000000-0000-4000-8000-000000000001";
const ARTICLE1_SLUG = "nairobi-women-representative-development-record-2026";
const PAP_SLUG = "passaris-pan-african-parliament-womens-rights-december-2026";
const PAP_URL = "https://sauti-mtaani-news-epegjv.v2.appdeploy.ai/pap-december-2026.html";
const PRIVATE_BUCKET = "news-media-private";
const PAP_MEDIA_DIR = path.join(".data", "import", "pap");

// Bracketed ALL-CAPS tokens are flagged for editorial review. Source content
// is imported verbatim; nothing is silently substituted.
const PLACEHOLDER_RE = /\[[A-Z][A-Z_]{2,}\]/g;

interface LegacyImage {
  ref: string;
  file: string | null;
  sourceUrl: string;
  alt: string;
  caption: string | null;
  credit: string | null;
  creditUrl: string | null;
  downloaded: boolean;
}

interface LegacyPayload {
  headline: string;
  standfirst: string;
  disclosure: string;
  doc: RichTextDoc;
  images: LegacyImage[];
  sourceUrl: string;
}

/** Loads KEY=VALUE pairs from .env.local into process.env (existing wins). */
function loadEnvFile(): void {
  const file = path.join(process.cwd(), ".env.local");
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    const match = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
    if (!match || line.trimStart().startsWith("#")) continue;
    const key = match[1]!;
    let value = match[2]!.trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!process.env[key]) process.env[key] = value;
  }
}

function scanText(label: string, value: string, hits: Set<string>): void {
  for (const hit of value.match(PLACEHOLDER_RE) ?? []) hits.add(`${label}: ${hit}`);
}

function scanPlaceholders(doc: RichTextDoc, fields: Record<string, string>): Set<string> {
  const hits = new Set<string>();
  for (const [label, value] of Object.entries(fields)) scanText(label, value, hits);
  const walk = (node: RichTextNode) => {
    if (typeof node.text === "string") scanText("body text", node.text, hits);
    for (const key of ["alt", "caption", "credit", "creditUrl", "title"]) {
      const v = node.attrs?.[key];
      if (typeof v === "string") scanText(`figure ${key}`, v, hits);
    }
    node.content?.forEach(walk);
  };
  doc.content.forEach(walk);
  return hits;
}

interface MediaSpec {
  id: string;
  ref: string;
  filePath: string;
  alt: string;
  caption: string | null;
  credit: string | null;
  creditUrl: string | null;
  sourceUrl: string;
}

/** Uploads original + derivatives, verifies every object, then upserts the row. */
async function importMedia(
  supabase: SupabaseClient,
  spec: MediaSpec,
): Promise<{ ok: boolean; storagePath?: string; variants?: MediaAsset["variants"] }> {
  const buffer = fs.readFileSync(spec.filePath);
  const processed = await processImage(buffer);
  const stored = await storeProcessedImage(spec.id, processed);

  const expected = [
    stored.storagePath,
    ...Object.values(stored.variants).map((v) => v?.path).filter((p): p is string => Boolean(p)),
  ];
  const { data: objects, error: listError } = await supabase.storage
    .from(PRIVATE_BUCKET)
    .list(spec.id, { limit: 100 });
  if (listError) {
    console.error(`  Storage list failed for ${spec.ref}: ${listError.message}`);
    return { ok: false };
  }
  const present = new Set((objects ?? []).map((o) => `${spec.id}/${o.name}`));
  const missing = expected.filter((p) => !present.has(p));
  if (missing.length) {
    console.error(`  Storage verification failed for ${spec.ref}; missing: ${missing.join(", ")}`);
    return { ok: false };
  }

  const { error } = await supabase.from("news_media").upsert(
    {
      id: spec.id,
      storage_path: stored.storagePath,
      mime_type: processed.original.mimeType,
      width: processed.width,
      height: processed.height,
      bytes: processed.original.bytes,
      alt_text: spec.alt,
      caption: spec.caption,
      credit: spec.credit,
      credit_url: spec.creditUrl,
      source_url: spec.sourceUrl,
      rights: "third-party",
      rights_note:
        "Imported from the previously published article. The editorial desk must confirm permission and licence terms with the rights holder before this image is published.",
      event_date: null,
      variants: stored.variants,
      is_public: false,
      published_at: null,
      uploaded_by: null,
      created_at: SEED_DATE,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "id" },
  );
  if (error) {
    console.error(`  Media row failed for ${spec.ref}: ${error.message}`);
    return { ok: false };
  }
  console.log(`  Media ${spec.ref} -> ${stored.storagePath} (${expected.length} objects verified)`);
  return { ok: true, storagePath: stored.storagePath, variants: stored.variants };
}

function substituteMedia(
  doc: RichTextDoc,
  byRef: Map<string, { id: string; storagePath: string; variants?: MediaAsset["variants"] }>,
): RichTextDoc {
  const walk = (node: RichTextNode): RichTextNode => {
    if (node.type === "figure" && node.attrs) {
      const ref = typeof node.attrs.imageRef === "string" ? node.attrs.imageRef : undefined;
      const media = ref ? byRef.get(ref) : undefined;
      if (media) {
        // Body figures must reference a derivative, never the original:
        // originals stay private even for published articles.
        const srcSet = (["thumb", "medium", "hero"] as const)
          .flatMap((key) => {
            const variant = media.variants?.[key];
            return variant ? [`/media/${variant.path} ${variant.width}w`] : [];
          })
          .join(", ");
        return {
          ...node,
          attrs: {
            ...node.attrs,
            src: media.variants?.hero ? `/media/${media.variants.hero.path}` : `/media/${media.id}/hero.webp`,
            srcSet,
            mediaId: media.id,
          },
        };
      }
    }
    if (node.content) return { ...node, content: node.content.map(walk) };
    return node;
  };
  return { ...doc, content: doc.content.map(walk) };
}

async function linkTags(
  supabase: SupabaseClient,
  articleId: string,
  names: string[],
): Promise<string[]> {
  const failures: string[] = [];
  const { data: tags } = await supabase.from("news_tags").select("id, name");
  const byName = new Map((tags ?? []).map((t) => [t.name.toLowerCase(), t.id as string]));
  for (const name of names) {
    const tagId = byName.get(name.toLowerCase());
    if (!tagId) {
      console.warn(`  Tag not found, skipping: ${name}`);
      continue;
    }
    const { error } = await supabase
      .from("news_article_tags")
      .upsert({ article_id: articleId, tag_id: tagId }, { onConflict: "article_id,tag_id" });
    if (error) failures.push(`${name}: ${error.message}`);
  }
  return failures;
}

/* -------------------------------------------------------------------------- */
/* Article 2 (PAP) recovery                                                    */
/* -------------------------------------------------------------------------- */

interface PapImage {
  ref: string;
  file: string;
  sourceUrl: string;
  alt: string;
  caption: string | null;
  credit: string | null;
  creditUrl: string | null;
}

function cleanText(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

/* eslint-disable @typescript-eslint/no-explicit-any */
function inlineNodes($: cheerio.CheerioAPI, $el: any): RichTextNode[] {
  const out: RichTextNode[] = [];
  const walkInline = (node: any, marks: Array<Record<string, unknown>>) => {
    if (node.type === "text") {
      const text = node.data.replace(/\s+/g, " ");
      if (text.trim()) out.push({ type: "text", text, ...(marks.length ? { marks: marks as never } : {}) });
      return;
    }
    if (node.type !== "tag") return;
    const child = $(node);
    let next = marks;
    if (child.is("strong, b")) next = [...marks, { type: "bold" }];
    else if (child.is("em, i")) next = [...marks, { type: "italic" }];
    else if (child.is("a[href]")) next = [...marks, { type: "link", attrs: { href: child.attr("href") } }];
    child.contents().each((_i: number, c: any) => walkInline(c, next));
  };
  $el.contents().each((_i: number, c: any) => walkInline(c, []));
  return out;
}

async function recoverPapArticle(supabase: SupabaseClient): Promise<void> {
  console.log("--- Article 2 (PAP) recovery ---");
  const { data: existing } = await supabase
    .from("news_articles")
    .select("id, status, content_json")
    .eq("slug", PAP_SLUG)
    .maybeSingle();
  if (!existing) {
    console.error("PAP article not found in database; aborting its recovery.");
    return;
  }
  if (existing.status !== "draft") {
    console.error(`PAP article is ${existing.status}, not draft; aborting before any writes.`);
    return;
  }
  const currentBlocks = ((existing.content_json as RichTextDoc)?.content ?? []).length;
  const hasFigures = JSON.stringify(existing.content_json ?? {}).includes('"mediaId":"');
  if (currentBlocks >= 8 && hasFigures) {
    console.log("PAP article already has recovered content with media; skipping (editorial changes preserved).");
    return;
  }

  const res = await fetch(PAP_URL, { headers: { "user-agent": "SautiMtaaniNewsImporter/1.0" } });
  if (!res.ok) throw new Error(`Failed to fetch PAP article: HTTP ${res.status}`);
  const $ = cheerio.load(await res.text());
  const $article = $("article#article").first();
  if (!$article.length) throw new Error("PAP page: article#article not found.");

  const headline = cleanText($article.find("h1").first().text());
  const standfirst = cleanText($article.find("p.standfirst").first().text());

  fs.mkdirSync(PAP_MEDIA_DIR, { recursive: true });
  const images: PapImage[] = [];
  const blocks: RichTextNode[] = [];
  let counter = 0;

  const handleFigure = async ($fig: any) => {
    const $img = $fig.find("img").first();
    const rawSrc = $img.attr("src") ?? "";
    if (!rawSrc) return;
    counter += 1;
    const ref = `__PAP_${counter}__`;
    const absolute = new URL(rawSrc, PAP_URL).toString();
    const ext = absolute.split("?")[0]!.match(/\.(jpe?g|png|webp|avif)$/i)?.[1]?.toLowerCase() ?? "jpg";
    const filename = `pap-${String(counter).padStart(2, "0")}.${ext === "jpeg" ? "jpg" : ext}`;
    const filePath = path.join(PAP_MEDIA_DIR, filename);
    if (!fs.existsSync(filePath)) {
      const imgRes = await fetch(absolute, {
        headers: {
          "user-agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36",
          referer: PAP_URL,
        },
      });
      if (imgRes.ok) {
        fs.writeFileSync(filePath, Buffer.from(await imgRes.arrayBuffer()));
      } else {
        // Some CDNs block Node's TLS fingerprint (403) but serve curl fine.
        try {
          execFileSync("curl.exe", [
            "-sL", "--fail", "-o", filePath,
            "-H", "User-Agent: Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36",
            "-H", `Referer: ${PAP_URL}`,
            absolute,
          ]);
        } catch {
          throw new Error(`Failed to download PAP image ${absolute}: HTTP ${imgRes.status} (curl fallback also failed)`);
        }
      }
    }
    const captionText = cleanText($fig.find("figcaption").text());
    const creditMatch = captionText.match(/^(.*?)(?:File photo:|Photo:)?\s*([^.!?]*)$/);
    const image: PapImage = {
      ref,
      file: filePath,
      sourceUrl: absolute,
      alt: cleanText($img.attr("alt") ?? "") || captionText || "Editorial photograph",
      caption: captionText || null,
      credit: creditMatch?.[2]?.trim() || null,
      creditUrl: null,
    };
    images.push(image);
    blocks.push({
      type: "figure",
      attrs: {
        src: "",
        srcSet: "",
        sizes: "(min-width: 1024px) 720px, 100vw",
        width: null,
        height: null,
        alt: image.alt,
        caption: image.caption ?? "",
        credit: image.credit ?? "",
        creditUrl: "",
        mediaId: "",
        imageRef: ref,
        sourceUrl: absolute,
      },
    });
  };

  const walkBlocks = async ($parent: any) => {
    for (const child of $parent.children().toArray()) {
      const $el = $(child);
      const tag = (child as { tagName?: string }).tagName?.toLowerCase();
      if (!tag) continue;
      if ($el.is("h1, p.kicker, p.standfirst, .byline, .share, #manual")) continue;
      if ($el.is("h2, h3, h4")) {
        blocks.push({
          type: "heading",
          attrs: { level: $el.is("h2") ? 2 : 3 },
          content: inlineNodes($, $el),
        });
      } else if ($el.is("figure")) {
        await handleFigure($el);
      } else if ($el.is("blockquote")) {
        blocks.push({ type: "blockquote", content: [{ type: "paragraph", content: inlineNodes($, $el) }] });
      } else if ($el.is("ul, ol")) {
        const items: RichTextNode[] = [];
        $el.children("li").each((_, li) => {
          items.push({ type: "listItem", content: [{ type: "paragraph", content: inlineNodes($, $(li)) }] });
        });
        if (items.length) blocks.push({ type: $el.is("ol") ? "orderedList" : "bulletList", content: items });
      } else if ($el.is("p")) {
        const content = inlineNodes($, $el);
        if (content.length) blocks.push({ type: "paragraph", content });
      } else {
        await walkBlocks($el);
      }
    }
  };
  await walkBlocks($article);

  if (!blocks.length || !images.length) {
    console.error("PAP recovery produced no usable content/images; aborting finalization.");
    return;
  }

  const failures: string[] = [];
  const byRef = new Map<string, { id: string; storagePath: string; variants?: MediaAsset["variants"] }>();
  for (let i = 0; i < images.length; i++) {
    const image = images[i]!;
    const id = `11000000-0000-4000-8000-${String(i + 1).padStart(12, "0")}`;
    const result = await importMedia(supabase, {
      id,
      ref: image.ref,
      filePath: image.file,
      alt: image.alt,
      caption: image.caption,
      credit: image.credit,
      creditUrl: image.creditUrl,
      sourceUrl: image.sourceUrl,
    });
    if (result.ok && result.storagePath) byRef.set(image.ref, { id, storagePath: result.storagePath, variants: result.variants });
    else failures.push(image.ref);
  }
  if (failures.length) {
    console.error(`PAP media failures (${failures.join(", ")}); article left unchanged. Re-run to resume.`);
    process.exitCode = 1;
    return;
  }

  const doc = substituteMedia({ type: "doc", content: blocks } as RichTextDoc, byRef);
  const hits = scanPlaceholders(doc, { headline, standfirst });
  for (const hit of hits) console.warn(`  [editorial-review] PAP ${hit}`);
  const derived = deriveContent(doc);

  const firstId = byRef.get("__PAP_1__")?.id ?? null;
  const { error } = await supabase
    .from("news_articles")
    .update({
      headline: headline || undefined,
      standfirst: standfirst || undefined,
      featured_media_id: firstId,
      og_media_id: firstId,
      content_json: doc,
      content_html: derived.contentHtml,
      plain_text: derived.plainText,
      reading_minutes: derived.readingMinutes,
      seo_title: headline.slice(0, 70) || undefined,
      seo_description: (standfirst || "").slice(0, 200) || undefined,
      updated_at: new Date().toISOString(),
    })
    .eq("id", existing.id);
  if (error) throw new Error(`PAP article update failed: ${error.message}`);
  console.log(`PAP article recovered: ${blocks.length} blocks, ${byRef.size} images.`);
}
/* eslint-enable @typescript-eslint/no-explicit-any */

/* -------------------------------------------------------------------------- */
/* Main                                                                        */
/* -------------------------------------------------------------------------- */

async function main() {
  loadEnvFile();
  process.env.NEWS_DATA_SOURCE = process.env.NEWS_DATA_SOURCE ?? "supabase";

  const url = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    console.error(
      "Missing SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY. Put them in .env.local " +
        "(gitignored) or the environment and re-run. Never commit them.",
    );
    process.exit(1);
  }
  const supabase = createClient(url, serviceKey, { auth: { persistSession: false } });

  const legacyPath = path.join(process.cwd(), "content", "legacy-article.json");
  if (!fs.existsSync(legacyPath)) throw new Error("content/legacy-article.json is missing.");
  const legacy = JSON.parse(fs.readFileSync(legacyPath, "utf8")) as LegacyPayload;

  /* Preflight: verify every source file before any write. */
  const missingFiles: string[] = [];
  for (const image of legacy.images) {
    if (!image.downloaded || !image.file) continue;
    if (!fs.existsSync(path.join(process.cwd(), image.file))) missingFiles.push(image.file);
  }
  if (missingFiles.length) {
    console.error(`Preflight failed; missing source files:\n  ${missingFiles.join("\n  ")}`);
    process.exit(1);
  }

  /* Preflight: article status and media ownership, before modifying anything. */
  const { data: existingArticle } = await supabase
    .from("news_articles")
    .select("id, status")
    .eq("id", ARTICLE1_ID)
    .maybeSingle();
  if (existingArticle && existingArticle.status !== "draft") {
    console.error(`Article 1 already exists as ${existingArticle.status}; aborting before any writes.`);
    process.exit(1);
  }

  const expectedIds = legacy.images
    .filter((i) => i.downloaded && i.file)
    .map((_, i) => `10000000-0000-4000-8000-${String(i + 1).padStart(12, "0")}`);
  const { data: ownedRows } = await supabase
    .from("news_media")
    .select("id, storage_path")
    .in("id", expectedIds);
  for (const row of ownedRows ?? []) {
    if (!row.storage_path.startsWith(`${row.id}/`)) {
      console.error(`Media ${row.id} has unexpected storage_path ${row.storage_path}; aborting (possible ID collision).`);
      process.exit(1);
    }
  }

  const { data: category } = await supabase
    .from("news_categories")
    .select("id")
    .eq("slug", "governance")
    .maybeSingle();
  if (!category) throw new Error("Governance category not found; run the foundation seed first.");
  const { data: author } = await supabase
    .from("news_authors")
    .select("id")
    .eq("slug", "editorial-desk")
    .maybeSingle();

  /* Media: upload + verify everything; abort finalization on any failure. */
  const failures: string[] = [];
  const byRef = new Map<string, { id: string; storagePath: string; variants?: MediaAsset["variants"] }>();
  let mediaIndex = 0;
  for (const image of legacy.images) {
    if (!image.downloaded || !image.file) continue;
    mediaIndex += 1;
    const id = `10000000-0000-4000-8000-${String(mediaIndex).padStart(12, "0")}`;
    const result = await importMedia(supabase, {
      id,
      ref: image.ref,
      filePath: path.join(process.cwd(), image.file),
      alt: image.alt || image.caption || "Editorial photograph",
      caption: image.caption,
      credit: image.credit,
      creditUrl: image.creditUrl,
      sourceUrl: image.sourceUrl,
    });
    if (result.ok && result.storagePath) byRef.set(image.ref, { id, storagePath: result.storagePath, variants: result.variants });
    else failures.push(image.ref);
  }
  if (failures.length) {
    console.error(`Media failures (${failures.join(", ")}); article NOT finalized. Re-run to resume.`);
    process.exit(1);
  }

  const doc = substituteMedia(JSON.parse(JSON.stringify(legacy.doc)) as RichTextDoc, byRef);
  const hits = scanPlaceholders(doc, {
    headline: legacy.headline,
    standfirst: legacy.standfirst ?? "",
    disclosure: legacy.disclosure ?? "",
  });
  for (const hit of hits) console.warn(`  [editorial-review] ${hit}`);

  const derived = deriveContent(doc);
  const featured = byRef.get("__MEDIA_1__")?.id ?? null;
  const { error: articleError } = await supabase.from("news_articles").upsert(
    {
      id: ARTICLE1_ID,
      slug: ARTICLE1_SLUG,
      headline: legacy.headline,
      standfirst: legacy.standfirst || null,
      editorial_disclosure: legacy.disclosure || null,
      category_id: category.id,
      author_id: author?.id ?? null,
      status: "draft" as const,
      featured_media_id: featured,
      og_media_id: featured,
      content_json: doc,
      content_html: derived.contentHtml,
      plain_text: derived.plainText,
      reading_minutes: derived.readingMinutes,
      is_featured: true,
      is_editors_pick: true,
      is_breaking: false,
      seo_title: legacy.headline.slice(0, 70),
      seo_description: (legacy.standfirst || "").slice(0, 200) || null,
      canonical_url: null,
      noindex: false,
      correction_note: null,
      corrected_at: null,
      import_source_url: legacy.sourceUrl,
      published_at: null,
      created_at: SEED_DATE,
      updated_at: new Date().toISOString(),
      view_count: 0,
    },
    { onConflict: "id" },
  );
  if (articleError) throw new Error(`Article upsert failed: ${articleError.message}`);
  console.log(`Article 1 draft ready: ${legacy.headline}`);

  const tagFailures = await linkTags(supabase, ARTICLE1_ID, [
    "Women Representatives",
    "NGAAF",
    "Bursaries",
    "Nairobi County",
    "Economic Empowerment",
    "Vocational Training",
    "Creative Economy",
    "Community Health",
  ]);
  if (tagFailures.length) {
    console.error(`Tag link failures:\n  ${tagFailures.join("\n  ")}`);
    process.exitCode = 1;
  } else {
    console.log("Tags linked successfully.");
  }

  await recoverPapArticle(supabase);

  const [{ count: drafts }, { count: published }, { count: mediaCount }] = await Promise.all([
    supabase.from("news_articles").select("*", { count: "exact", head: true }).eq("status", "draft"),
    supabase.from("news_articles").select("*", { count: "exact", head: true }).eq("status", "published"),
    supabase.from("news_media").select("*", { count: "exact", head: true }),
  ]);
  console.log("--- Verification ---");
  console.log(`Draft articles: ${drafts ?? "?"} | Published: ${published ?? "?"} | Media rows: ${mediaCount ?? "?"}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
