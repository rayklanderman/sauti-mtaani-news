import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { load } from "cheerio";
import { isTag, isText, type AnyNode, type Element } from "domhandler";

import { getScriptRepository, resolveDataSource } from "@/lib/data";
import type { Actor, ArticleInput } from "@/lib/data/types";
import { serverEnv } from "@/lib/env.server";
import { processImage } from "@/lib/media/process";
import { storeProcessedImage } from "@/lib/media/storage";
import { collectMediaIds, publishMediaAssets, validateForPublication } from "@/lib/publishing";
import type { MediaAsset, RichTextMark, RichTextNode } from "@/lib/types";
import { richTextSchema } from "@/lib/validation/schemas";

const slug = "esther-passaris-builds-home-elias-kibet-rono-family-kericho";
const articleId = "b344b031-0c74-420e-8daa-5b3ef7dd0fa0";
const editor: Actor = { id: null, email: null, role: "editor" };
const directory = join(process.cwd(), "content", "releases", "elias-rono");
const k24 = "https://k24.digital/entertainment/celebrity/esther-passaris-hands-over-three-bedroom-house-to-family-of-boy-who-died-in-bunyala-manhole-tragedy";
const construction = "https://www.tuko.co.ke/people/family/649120-baby-elias-geoffrey-mosiria-starts-building-house-family-5-year-fell-manhole/";
const home = "https://www.tuko.co.ke/people/family/650762-geoffrey-mosiria-fulfils-promise-building-3-bedroom-bungalow-late-baby-eliass-family/";
const photos = [
  {
    id: "03c0503e-1bec-40c9-a5b9-1c0708f4aa1b",
    file: "passaris-social.jpg",
    altText: "Esther Passaris speaks into microphones at Elias Kibet Rono’s burial in Kericho",
    caption: "Esther Passaris addresses mourners at Elias Kibet Rono’s burial in Kericho on 23 December 2026.",
    credit: "K24 Digital screengrab, cropped",
    creditUrl: k24,
    eventDate: "2026-12-23",
  },
  {
    id: "da7f2770-9ec9-4f42-9555-59d92f712ca4",
    file: "rono-family-construction.jpg",
    altText: "Workers prepare the site and a truck delivers aggregate, with a portrait of Elias inset",
    caption: "Site preparations and materials for the Kericho housing project, with a portrait of Elias.",
    credit: "Facebook photographs via TUKO.co.ke",
    creditUrl: construction,
    eventDate: null,
  },
  {
    id: "6d7ef26f-7e25-414a-a240-5f32ecd64743",
    file: "rono-family-home.jpg",
    altText: "The completed three-bedroom house in Kericho alongside a photograph of Elias displayed at the funeral",
    caption: "The completed house and a memorial photograph of Elias at the burial.",
    credit: "Facebook photographs via TUKO.co.ke",
    creditUrl: home,
    eventDate: "2026-12-23",
  },
] as const;

const [feature] = photos;
const basis = "Article-specific editorial use approved by the commissioning newsroom for reporting on the burial and construction. Use the credited published images only to illustrate the events in this feature.";

function inline(node: AnyNode, marks: RichTextMark[] = []): RichTextNode[] {
  if (isText(node)) return node.data ? [{ type: "text", text: node.data, ...(marks.length ? { marks } : {}) }] : [];
  if (!isTag(node)) return [];
  const mark: RichTextMark | undefined = node.name === "a"
    ? { type: "link", attrs: { href: node.attribs.href } }
    : node.name === "strong" ? { type: "bold" } : undefined;
  return node.children.flatMap((child) => inline(child, mark ? [...marks, mark] : marks));
}

function blocks(node: Element): RichTextNode[] {
  if (node.name === "p" || node.name === "h2" || node.name === "h3") {
    return [{
      type: node.name === "p" ? "paragraph" : "heading",
      ...(node.name === "p" ? {} : { attrs: { level: Number(node.name[1]) } }),
      content: node.children.flatMap((child) => inline(child)),
    }];
  }
  if (node.name === "ul") {
    return [{ type: "bulletList", content: node.children.filter(isTag).map((item) => ({
      type: "listItem",
      content: [{ type: "paragraph", content: item.children.flatMap((child) => inline(child)) }],
    })) }];
  }
  if (node.name === "div" && node.attribs.class === "compare") {
    const columns = node.children.filter(isTag).map((column) => column.children.filter(isTag));
    return [{ type: "table", content: [
      { type: "tableRow", content: columns.map(([title]) => ({
        type: "tableHeader", content: [{ type: "paragraph", content: title?.children.flatMap((child) => inline(child)) ?? [] }],
      })) },
      { type: "tableRow", content: columns.map(([, ...body]) => ({
        type: "tableCell", content: body.flatMap(blocks),
      })) },
    ] }];
  }
  if (node.name === "figure") {
    const image = node.children.filter(isTag).find((child) => child.name === "img");
    if (image) {
      const photo = photos.find(({ file }) => file === image.attribs.src);
      if (!photo || photo.id === feature.id) throw new Error("Unexpected or repeated editorial photograph.");
      return [{ type: "figure", attrs: {
        mediaId: photo.id, src: "/media/" + photo.id + "/hero.webp", alt: photo.altText, caption: photo.caption,
        credit: photo.credit, creditUrl: photo.creditUrl, width: Number(image.attribs.width), height: Number(image.attribs.height),
      } }];
    }
    const player = node.children.filter(isTag).find((child) => child.name === "iframe");
    const url = player?.attribs.src;
    if (player && url) return [{ type: "embed", attrs: {
      provider: "youtube",
      url,
      title: player.attribs.title,
      caption: url.includes("E4gZ0OgLbTE")
        ? "Passaris explains how she commissioned Oris. Esther Passaris Official / YouTube."
        : "The family’s home is dedicated in Kericho. Kenya Digital News / YouTube.",
    } }];
  }
  throw new Error("Unexpected article block: " + node.name);
}

async function main() {
  const checkOnly = process.argv.includes("--check");
  if (!checkOnly && process.env.VERCEL_ENV !== "production") return;
  if (!checkOnly && process.env.VERCEL_GIT_COMMIT_REF !== "main") throw new Error("This editorial release expects GitHub main.");

  const $ = load(await readFile(join(directory, "article.html"), "utf8"));
  const headline = $("article h1").text().trim();
  const standfirst = $(".standfirst").text().trim();
  const description = $('meta[name="description"]').attr("content") ?? null;
  const content = $(".body").children().toArray().flatMap(blocks);
  const contentJson = { type: "doc" as const, content };
  richTextSchema.parse(contentJson);
  const embeds = content.filter(({ type }) => type === "embed");
  const figures = content.filter(({ type }) => type === "figure");
  if (!headline || !standfirst || figures.length !== 2 || embeds.length !== 2
    || embeds[0]?.attrs?.url !== "https://www.youtube-nocookie.com/embed/E4gZ0OgLbTE?start=2375"
    || embeds[1]?.attrs?.url !== "https://www.youtube-nocookie.com/embed/wRQHvW9zeB0") {
    throw new Error("The editorial release is missing required copy, photographs or video settings.");
  }

  if (checkOnly) {
    await Promise.all(photos.map(async ({ file }) => processImage(await readFile(join(directory, file)))));
    console.log("Editorial package checked: 3 photographs, 2 videos and " + content.length + " body blocks.");
    return;
  }

  if (resolveDataSource() !== "supabase"
    || !serverEnv.supabaseUrl || new URL(serverEnv.supabaseUrl).hostname !== "tdslxshxvcmxsbgnrjkk.supabase.co") {
    throw new Error("The production news database is unavailable for this release.");
  }

  const repo = getScriptRepository();
  const matching = await repo.listAdminArticles({ q: slug });
  const prior = matching.items.find((candidate) => candidate.slug === slug);
  if (prior?.status === "published") {
    console.log("The Rono handover feature is already live.");
    return;
  }
  if (prior && (prior.id !== articleId || prior.status !== "draft")) {
    throw new Error("The planned URL is in use by another editorial item.");
  }

  const [sections, author, tags] = await Promise.all([
    repo.listCategories(true), repo.getAuthorBySlug("editorial-desk"), repo.listTags(),
  ]);
  const bySlug = new Map(sections.map((section) => [section.slug, section]));
  const secondary = ["community", "national", "nairobi"].map((key) => bySlug.get(key));
  if (!author || secondary.some((section) => !section?.isActive)) {
    throw new Error("The expected author and editorial sections must exist.");
  }

  const humanity = bySlug.get("humanity");
  const category = humanity?.isActive ? humanity : await repo.upsertCategory({
    slug: "humanity", name: "Humanity", description: "Reporting on people, care and community action.",
    seoTitle: null, seoDescription: null, isActive: true,
    position: humanity?.position ?? Math.max(0, ...sections.map(({ position }) => position)) + 1,
  }, humanity?.id ?? null, editor);

  const names = ["Esther Passaris", "Elias Kibet Rono", "Geoffrey Mosiria", "William Ruto", "Kithure Kindiki",
    "Aaron Cheruiyot", "Kericho County", "Nairobi County", "Bunyala Road", "Humanitarian Support",
    "Public Accountability", "Fact Check", "Community Development"];
  const knownTags = new Map(tags.map((tag) => [tag.name.toLowerCase(), tag]));
  const tagIds = await Promise.all(names.map(async (name) => (
    knownTags.get(name.toLowerCase()) ?? await repo.createTag(name, editor)
  ).id));

  for (const photo of photos) {
    const existing = await repo.getMedia(photo.id);
    if (existing) {
      if (existing.creditUrl !== photo.creditUrl || existing.rights !== "fair-dealing") {
        throw new Error("An unrelated asset occupies a release media identifier.");
      }
      continue;
    }
    const processed = await processImage(await readFile(join(directory, photo.file)), photo.id === feature.id);
    const stored = await storeProcessedImage(photo.id, processed);
    const now = new Date().toISOString();
    const asset: MediaAsset = {
      ...stored, id: photo.id, mimeType: processed.original.mimeType,
      width: processed.width, height: processed.height, bytes: processed.original.bytes,
      altText: photo.altText, caption: photo.caption, credit: photo.credit, creditUrl: photo.creditUrl,
      sourceUrl: photo.creditUrl, rights: "fair-dealing", rightsNote: basis, eventDate: photo.eventDate,
      uploadedBy: null, isPublic: false, publishedAt: null, createdAt: now, updatedAt: now,
    };
    await repo.createMedia(asset, editor);
  }

  const input: ArticleInput = {
    slug, headline, standfirst, contentJson,
    categoryId: category.id, secondaryCategoryIds: secondary.flatMap((section) => section ? [section.id] : []),
    authorId: author.id, featuredMediaId: feature.id, ogMediaId: feature.id, tagIds,
    editorialDisclosure: null, correctionNote: null,
    seo: { title: $("title").text().trim(), description, canonicalUrl: null, noindex: false, ogMediaId: feature.id },
    isFeatured: true, isEditorsPick: true, isBreakingCandidate: false,
  };
  const article = prior ?? await repo.createArticle(input, "draft", editor, articleId);

  for (const photo of photos) {
    if ((await repo.listAudit(1, { articleId: article.id, mediaId: photo.id })).length) continue;
    await repo.logAudit({
      actorId: null, actorEmail: null, action: "publishing.source_photo_approved",
      entityType: "article", entityId: article.id, summary: "Newsroom-approved photograph for this release",
      metadata: { mediaId: photo.id, rights: "fair-dealing", basis, sourceUrl: photo.creditUrl },
    });
  }

  const validation = await validateForPublication(article, repo);
  if (validation.blocking.length) throw new Error(validation.blocking.join(" "));
  await publishMediaAssets(collectMediaIds(article), article.id);
  const published = await repo.setArticleStatus(article.id, "published", editor, {
    expectedUpdatedAt: article.updatedAt,
    publishedAt: new Date().toISOString(),
    note: "Direct production publication authorised by the newsroom",
  });
  await repo.logAudit({
    actorId: null, actorEmail: null, action: "article.publish", entityType: "article", entityId: published.id,
    summary: "Published the Rono family home feature in the GitHub production release",
    metadata: { slug, method: "newsroom-authorised production release", warnings: validation.warnings },
  });
  console.log("Published " + published.slug + " at " + published.publishedAt);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
