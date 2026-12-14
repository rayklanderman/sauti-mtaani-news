/**
 * Imports the Nairobi development record article (content/legacy-article.json)
 * into Supabase as a DRAFT and uploads its photographs to the private bucket.
 *
 * Idempotent and resumable: media IDs are deterministic by image index,
 * storage uploads use upsert, and DB writes use onConflict upserts.
 * A published article is never overwritten back to draft.
 *
 * Requires (server-only, never commit):
 *   SUPABASE_URL or NEXT_PUBLIC_SUPABASE_URL
 *   SUPABASE_SERVICE_ROLE_KEY
 *
 * Run: npx tsx scripts/import-article1.ts
 */
import fs from "node:fs";
import path from "node:path";

import { createClient } from "@supabase/supabase-js";

import { processImage } from "@/lib/media/process";
import { storeProcessedImage } from "@/lib/media/storage";
import type { RichTextDoc, RichTextNode } from "@/lib/types";

const SEED_DATE = "2026-12-09T06:00:00.000Z";
const ARTICLE_ID = "20000000-0000-4000-8000-000000000001";
const ARTICLE_SLUG = "nairobi-women-representative-development-record-2026";
const PAP_SLUG = "passaris-pan-african-parliament-womens-rights-december-2026";
const PRIVATE_BUCKET = "news-media-private";

// Matches bracketed ALL-CAPS placeholder tokens so they can be flagged for
// editorial review. Content is otherwise imported verbatim; nothing is
// silently substituted.
const PLACEHOLDER_RE = /\[[A-Z][A-Z_]{2,}\]/g;

interface LegacyImage {
  ref: string;
  file: string | null;
  sourceUrl: string;
  alt: string;
  caption: string | null;
  credit: string | null;
  creditUrl: string | null;
  width: number | null;
  height: number | null;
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

function flagPlaceholders(label: string, value: string): void {
  const hits = value.match(PLACEHOLDER_RE);
  if (hits?.length) {
    console.warn(`  [editorial-review] ${label} contains bracketed tokens: ${[...new Set(hits)].join(", ")}`);
  }
}

async function main() {
  process.env.NEWS_DATA_SOURCE = process.env.NEWS_DATA_SOURCE ?? "supabase";

  const url = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    console.error(
      "Missing SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY. Set them in the environment " +
        "(for example in .env.local, which is gitignored) and re-run. Do not commit them.",
    );
    process.exit(1);
  }
  const supabase = createClient(url, serviceKey, { auth: { persistSession: false } });

  const legacyPath = path.join(process.cwd(), "content", "legacy-article.json");
  if (!fs.existsSync(legacyPath)) {
    console.error("content/legacy-article.json is missing.");
    process.exit(1);
  }
  const legacy = JSON.parse(fs.readFileSync(legacyPath, "utf8")) as LegacyPayload;

  flagPlaceholders("headline", legacy.headline);
  flagPlaceholders("standfirst", legacy.standfirst ?? "");
  flagPlaceholders("disclosure", legacy.disclosure ?? "");

  // Resolve category + author by slug so the script does not depend on fixed IDs.
  const { data: category, error: catError } = await supabase
    .from("news_categories")
    .select("id")
    .eq("slug", "governance")
    .maybeSingle();
  if (catError || !category) throw new Error("Governance category not found; run the foundation seed first.");
  const { data: author } = await supabase
    .from("news_authors")
    .select("id")
    .eq("slug", "editorial-desk")
    .maybeSingle();

  // 1. Upload media first and verify each object exists before referencing it.
  const mediaByRef = new Map<string, { id: string; storagePath: string }>();
  let mediaIndex = 0;
  for (const image of legacy.images) {
    if (!image.downloaded || !image.file) {
      console.warn(`  Skipping ${image.ref}: not downloaded.`);
      continue;
    }
    mediaIndex += 1;
    const id = `10000000-0000-4000-8000-${String(mediaIndex).padStart(12, "0")}`;
    const filePath = path.join(process.cwd(), image.file);
    if (!fs.existsSync(filePath)) {
      console.error(`  Skipping ${image.ref}: file missing at ${image.file}`);
      continue;
    }

    const processed = await processImage(fs.readFileSync(filePath));
    const stored = await storeProcessedImage(id, processed);

    const { data: objects, error: listError } = await supabase.storage
      .from(PRIVATE_BUCKET)
      .list(id, { search: path.basename(stored.storagePath) });
    const verified = !listError && (objects ?? []).some((o) => `${id}/${o.name}` === stored.storagePath);
    if (!verified) {
      console.error(`  Storage verification failed for ${image.ref} (${stored.storagePath}); not creating DB row.`);
      continue;
    }

    const { error } = await supabase.from("news_media").upsert(
      {
        id,
        storage_path: stored.storagePath,
        mime_type: processed.original.mimeType,
        width: processed.width,
        height: processed.height,
        bytes: processed.original.bytes,
        alt_text: image.alt || image.caption || "Editorial photograph",
        caption: image.caption,
        credit: image.credit,
        credit_url: image.creditUrl,
        source_url: image.sourceUrl,
        rights: "third-party",
        rights_note:
          "Imported from the previously published special report. The editorial desk must confirm permission and licence terms with the rights holder before this image is published.",
        event_date: null,
        variants: stored.variants,
        is_public: false,
        published_at: null,
        uploaded_by: null,
        created_at: SEED_DATE,
        updated_at: SEED_DATE,
      },
      { onConflict: "id" },
    );
    if (error) {
      console.error(`  Media row failed for ${image.ref}:`, error.message);
      continue;
    }
    mediaByRef.set(image.ref, { id, storagePath: stored.storagePath });
    console.log(`  Media ${image.ref} -> ${stored.storagePath} (${processed.width}x${processed.height})`);
  }

  // 2. Substitute media references in the rich-text document.
  const walk = (node: RichTextNode): RichTextNode => {
    if (node.type === "figure" && node.attrs) {
      const ref = typeof node.attrs.imageRef === "string" ? node.attrs.imageRef : undefined;
      const media = ref ? mediaByRef.get(ref) : undefined;
      if (media) {
        return {
          ...node,
          attrs: {
            ...node.attrs,
            src: `/media/${media.storagePath}`,
            mediaId: media.id,
          },
        };
      }
    }
    if (node.content) return { ...node, content: node.content.map(walk) };
    return node;
  };
  const doc: RichTextDoc = { ...legacy.doc, content: legacy.doc.content.map(walk) };

  // 3. Upsert the article as a draft, unless a non-draft version already exists.
  const { data: existing } = await supabase
    .from("news_articles")
    .select("id, status")
    .eq("id", ARTICLE_ID)
    .maybeSingle();

  if (existing && existing.status !== "draft") {
    console.log(`Article already exists as ${existing.status}; leaving it untouched.`);
  } else {
    const featured = mediaByRef.get("__MEDIA_1__")?.id ?? null;
    const { error } = await supabase.from("news_articles").upsert(
      {
        id: ARTICLE_ID,
        slug: ARTICLE_SLUG,
        headline: legacy.headline,
        standfirst: legacy.standfirst || null,
        editorial_disclosure: legacy.disclosure || null,
        category_id: category.id,
        author_id: author?.id ?? null,
        status: "draft",
        featured_media_id: featured,
        og_media_id: featured,
        content_json: doc,
        content_html: "",
        plain_text: "",
        reading_minutes: 6,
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
    if (error) throw new Error(`Article upsert failed: ${error.message}`);
    console.log(`Article draft ready: ${legacy.headline}`);
  }

  // 4. Link tags that exist in the database (matched case-insensitively).
  const wanted = [
    "Women Representatives",
    "NGAAF",
    "Bursaries",
    "Nairobi County",
    "Economic Empowerment",
    "Vocational Training",
    "Creative Economy",
    "Community Health",
  ];
  const { data: tags } = await supabase.from("news_tags").select("id, name");
  const byName = new Map((tags ?? []).map((t) => [t.name.toLowerCase(), t.id]));
  for (const name of wanted) {
    const tagId = byName.get(name.toLowerCase());
    if (!tagId) {
      console.warn(`  Tag not found, skipping: ${name}`);
      continue;
    }
    await supabase
      .from("news_article_tags")
      .upsert({ article_id: ARTICLE_ID, tag_id: tagId }, { onConflict: "article_id,tag_id" });
  }

  // 5. Verify final state.
  const [{ count: articleCount }, { count: mediaCount }, { data: pap }] = await Promise.all([
    supabase.from("news_articles").select("*", { count: "exact", head: true }).eq("status", "draft"),
    supabase.from("news_media").select("*", { count: "exact", head: true }),
    supabase.from("news_articles").select("id, slug, status").eq("slug", PAP_SLUG).maybeSingle(),
  ]);
  console.log("--- Verification ---");
  console.log(`Draft articles: ${articleCount ?? "?"}`);
  console.log(`Media rows: ${mediaCount ?? "?"}`);
  console.log(`Media uploaded this run: ${mediaByRef.size}`);
  console.log(`PAP article: ${pap ? `${pap.slug} (${pap.status})` : "NOT FOUND"}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
