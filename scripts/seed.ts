/**
 * Seeds the editorial foundation and imports the migrated special report as a
 * DRAFT for editorial approval.
 *
 *   npm run seed            # idempotent
 *   npm run seed:reset      # removes the imported draft and re-imports it
 *
 * Works against the local filesystem store or a configured [PERSON_NAME] project.
 */
import fs from "node:fs";
import { createClient } from "@supabase/supabase-js";
import path from "node:path";

import { DEFAULT_AUTHORS, DEFAULT_CATEGORIES, DEFAULT_SETTINGS, DEFAULT_TAGS } from "@/content/defaults";
import { filesystemRepository } from "@/lib/data/filesystem";
import { createSupabaseRepository } from "@/lib/data/supabase";
import type { Actor, NewsRepository } from "@/lib/data/types";
import { resolveDataSource, supabaseAdminConfigured } from "@/lib/env.server";
import { processImage } from "@/lib/media/process";
import { storeProcessedImage } from "@/lib/media/storage";
import type { ArticleInput } from "@/lib/data/types";
import type { MediaAsset, RichTextDoc, RichTextNode } from "@/lib/types";

const SYSTEM: Actor = {
  id: null,
  email: "[EMAIL]",
  role: "admin",
};

const IMPORTED_SLUG = "nairobi-women-representative-development-record-2026";
const ADMIN_USER_ID = "00000000-0000-4000-8000-0000000000aa";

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
  kicker: string;
  byline: string;
  disclosure: string;
  doc: RichTextDoc;
  images: LegacyImage[];
  sourceUrl: string;
}

function repository(): NewsRepository {
  if (resolveDataSource() === "supabase") {
    if (!supabaseAdminConfigured()) {
      throw new Error(
        "SUPABASE_SERVICE_ROLE_KEY is required to seed a [PERSON_NAME] project. Add it to .env.local.",
      );
    }
    const url = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
    const client = createClient(url as string, process.env.SUPABASE_SERVICE_ROLE_KEY as string, {
      auth: { persistSession: false },
    });
    return createSupabaseRepository(client, client);
  }
  return filesystemRepository;
}

function srcSetFor(asset: MediaAsset): string {
  const parts: string[] = [];
  for (const key of ["thumb", "medium", "hero"] as const) {
    const variant = asset.variants[key];
    if (variant) parts.push(`/media/${variant.path} ${variant.width}w`);
  }
  return parts.join(", ");
}

function replaceImageRefs(doc: RichTextDoc, byRef: Map<string, MediaAsset>): RichTextDoc {
  const walk = (node: RichTextNode): RichTextNode => {
    if (node.type === "figure" && node.attrs) {
      const ref = node.attrs.imageRef as string | undefined;
      const asset = ref ? byRef.get(ref) : undefined;
      if (asset?.variants.hero) {
        return {
          ...node,
          attrs: {
            ...node.attrs,
            src: `/media/${asset.variants.hero.path}`,
            srcSet: srcSetFor(asset),
            width: asset.variants.hero.width,
            height: asset.variants.hero.height,
            mediaId: asset.id,
          },
        };
      }
    }
    if (node.content) return { ...node, content: node.content.map(walk) };
    return node;
  };
  return { ...doc, content: doc.content.map(walk) };
}

async function importImages(repo: NewsRepository, legacy: LegacyPayload): Promise<Map<string, MediaAsset>> {
  const byRef = new Map<string, MediaAsset>();
  const usable = legacy.images.filter((image) => image.downloaded && image.file);
  let index = 0;

  for (const image of usable) {
    index += 1;
    const id = `10000000-0000-4000-8000-${String(index).padStart(12, "0")}`;
    const existing = await repo.getMedia(id);
    if (existing) {
      byRef.set(image.ref, existing);
      continue;
    }

    const filePath = path.join(process.cwd(), image.file as string);
    const buffer = fs.readFileSync(filePath);
    const processed = await processImage(buffer);
    const stored = await storeProcessedImage(id, processed);

    const asset: MediaAsset = {
      id,
      storagePath: stored.storagePath,
      mimeType: processed.original.mimeType,
      width: processed.width,
      height: processed.height,
      bytes: processed.original.bytes,
      altText: image.alt || image.caption || "Editorial photograph",
      caption: image.caption,
      credit: image.credit,
      creditUrl: image.creditUrl,
      sourceUrl: image.sourceUrl,
      rights: "third-party",
      rightsNote:
        "Imported from the previously published special report. The editorial desk must confirm permission and licence terms with the rights holder before this image is published.",
      eventDate: null,
      variants: stored.variants,
      isPublic: false,
      publishedAt: null,
      uploadedBy: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    await repo.createMedia(asset, SYSTEM);
    byRef.set(image.ref, asset);
    console.log(`  processed image ${index}/${usable.length}`);
  }

  return byRef;
}

async function ensureTaxonomy(repo: NewsRepository) {
  const categories = await repo.listAllCategories();
  for (const category of DEFAULT_CATEGORIES) {
    const existing = categories.find((item) => item.slug === category.slug);
    await repo.upsertCategory(
      {
        slug: category.slug,
        name: category.name,
        description: category.description,
        seoTitle: category.seoTitle,
        seoDescription: category.seoDescription,
        position: category.position,
        isActive: true,
      },
      existing?.id ?? null,
      SYSTEM,
    );
  }

  const authors = await repo.listAllAuthors();
  for (const author of DEFAULT_AUTHORS) {
    const existing = authors.find((item) => item.slug === author.slug);
    await repo.upsertAuthor(
      {
        slug: author.slug,
        name: author.name,
        title: author.title,
        bio: author.bio,
        email: author.email,
        avatarUrl: author.avatarUrl,
        isActive: true,
      },
      existing?.id ?? null,
      SYSTEM,
    );
  }

  for (const tag of DEFAULT_TAGS) {
    await repo.createTag(tag.name, SYSTEM);
  }

  await repo.updateSettings(DEFAULT_SETTINGS, SYSTEM);
}

async function ensureAdminRole(repo: NewsRepository) {
  if (resolveDataSource() === "supabase") return;
  await repo.upsertEditorRole(ADMIN_USER_ID, "admin", "Newsroom Administrator", SYSTEM);
}

async function seedArticle(repo: NewsRepository, reset: boolean) {
  const articlePath = path.join(process.cwd(), "content", "legacy-article.json");
  if (!fs.existsSync(articlePath)) {
    console.warn("content/legacy-article.json is missing; skipping the imported article.");
    return;
  }
  const legacy = JSON.parse(fs.readFileSync(articlePath, "utf8")) as LegacyPayload;

  const existing = (await repo.listAdminArticles({ q: IMPORTED_SLUG, perPage: 5 })).items.find(
    (article) => article.slug === IMPORTED_SLUG,
  );

  if (existing && !reset) {
    console.log(`Article already imported (${existing.status}); leaving editorial changes untouched.`);
    return;
  }
  if (existing && reset) {
    await repo.deleteArticle(existing.id, SYSTEM);
    console.log("Removed the previous imported draft (--reset).");
  }

  const mediaByRef = await importImages(repo, legacy);
  const doc = replaceImageRefs(legacy.doc, mediaByRef);

  const categories = await repo.listAllCategories();
  const authors = await repo.listAllAuthors();
  const tags = await repo.listAllTags();

  const category = categories.find((item) => item.slug === "governance") ?? categories[0];
  const author = authors.find((item) => item.slug === "editorial-desk") ?? authors[0];
  if (!category) throw new Error("Categories were not seeded.");

  const featured = mediaByRef.get("__MEDIA_1__") ?? null;
  const tagNames = [
    "Women Representatives",
    "NGAAF",
    "Bursaries",
    "Nairobi",
    "Economic Empowerment",
    "Vocational Training",
    "Creative Economy",
    "Community Health",
  ];
  const tagIds = tags
    .filter((tag) => tagNames.some((name) => name.toLowerCase() === tag.name.toLowerCase()))
    .map((tag) => tag.id);

  const input: ArticleInput = {
    slug: IMPORTED_SLUG,
    headline: legacy.headline,
    standfirst: legacy.standfirst || null,
    editorialDisclosure: legacy.disclosure || null,
    categoryId: category.id,
    authorId: author?.id ?? null,
    featuredMediaId: featured?.id ?? null,
    ogMediaId: featured?.id ?? null,
    contentJson: doc,
    seo: {
      title: legacy.headline.slice(0, 70),
      description: (legacy.standfirst || "").slice(0, 200) || null,
      canonicalUrl: null,
      noindex: false,
      ogMediaId: featured?.id ?? null,
    },
    correctionNote: null,
    isFeatured: true,
    isEditorsPick: true,
    isBreakingCandidate: false,
    tagIds,
    importSourceUrl: legacy.sourceUrl,
    scheduledFor: null,
  };

  const article = await repo.createArticle(input, "draft", SYSTEM);
  console.log(`Imported "${article.headline}" as a draft at /news/${article.slug}`);
  console.log("Review it in /admin/articles before publishing.");
}

async function main() {
  const reset = process.argv.includes("--reset");
  const repo = repository();

  console.log(`Seeding [PERSON_NAME] using the ${resolveDataSource()} data source...`);
  await ensureTaxonomy(repo);
  await ensureAdminRole(repo);
  await seedArticle(repo, reset);

  console.log("Done.");
  console.log("Local admin sign-in uses NEWS_DEV_ADMIN_EMAIL / NEWS_DEV_ADMIN_PASSWORD from .env.local.");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
