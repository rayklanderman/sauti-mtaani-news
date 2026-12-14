/**
 * One-off, repeatable importer for the previously published special report.
 *
 *   npx tsx scripts/import-legacy-article.ts [--offline]
 *
 * It reads the archived HTML snapshot (or fetches it when --offline is absent),
 * converts the body into the platform's rich-text document format, downloads
 * the editorial photographs into content/media/legacy and writes
 * content/legacy-article.json. Nothing is published: the seed script imports
 * the result as a draft for editorial approval.
 *
 * The conversion is deliberately explicit rather than a generic HTML-to-JSON
 * blob: unknown markup is reported so an editor can review it.
 */
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import * as cheerio from "cheerio";
import type { Cheerio, CheerioAPI } from "cheerio";
import type { Element } from "domhandler";
import type { RichTextDoc, RichTextNode, StatItem } from "../lib/types";

const SOURCE_URL = "https://sauti-mtaani-news-epegjv.v2.appdeploy.ai/";
const RAW_HTML = path.join(process.cwd(), "content", "raw", "legacy-article.html");
const MEDIA_DIR = path.join(process.cwd(), "content", "media", "legacy");
const OUT_FILE = path.join(process.cwd(), "content", "legacy-article.json");

type CheerioNode = Cheerio<Element>;

interface DownloadedImage {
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
  error?: string;
}

const downloaded: DownloadedImage[] = [];
let imageCounter = 0;
const warnings: string[] = [];

function cleanText(value: string): string {
  return value.replace(/\s+/g, " ").replace(/\u00a0/g, " ").trim();
}

function absolute(href: string | undefined): string | null {
  if (!href) return null;
  try {
    return new URL(href, SOURCE_URL).toString();
  } catch {
    return null;
  }
}

/* -------------------------------------------------------------------------- */
/* Inline content                                                             */
/* -------------------------------------------------------------------------- */

function applyMark(nodes: RichTextNode[], mark: { type: string; attrs?: Record<string, unknown> }): RichTextNode[] {
  return nodes.map((node) => {
    if (node.type !== "text") return node;
    return { ...node, marks: [...(node.marks ?? []), mark] };
  });
}

function inlineFromNodes($: CheerioAPI, nodes: Element[]): RichTextNode[] {
  const out: RichTextNode[] = [];

  for (const node of nodes) {
    if ((node as { type: string }).type === "text") {
      const text = (node as unknown as { data: string }).data.replace(/\s+/g, " ");
      if (text.trim() || (text === " " && out.length)) {
        out.push({ type: "text", text });
      }
      continue;
    }
    if (node.type !== "tag") continue;

    const el = $(node);
    const tag = node.tagName.toLowerCase();
    const children = inlineFromNodes($, el.contents().toArray() as Element[]);

    switch (tag) {
      case "strong":
      case "b":
        out.push(...applyMark(children, { type: "bold" }));
        break;
      case "em":
      case "i":
        out.push(...applyMark(children, { type: "italic" }));
        break;
      case "u":
        out.push(...applyMark(children, { type: "underline" }));
        break;
      case "s":
        out.push(...applyMark(children, { type: "strike" }));
        break;
      case "code":
        out.push(...applyMark(children, { type: "code" }));
        break;
      case "a": {
        const href = absolute(el.attr("href"));
        if (!href) {
          out.push(...children);
          break;
        }
        out.push(...applyMark(children, { type: "link", attrs: { href } }));
        break;
      }
      case "br":
        out.push({ type: "hardBreak" });
        break;
      case "sup":
      case "sub":
      case "span":
      case "small":
      case "mark":
        out.push(...children);
        break;
      case "img":
        // Inline images are handled as block figures; ignore here.
        break;
      default:
        warnings.push(`Inline <${tag}> converted to plain text`);
        out.push(...children);
    }
  }

  return out;
}

function inline($: CheerioAPI, $el: CheerioNode): RichTextNode[] {
  return inlineFromNodes($, $el.contents().toArray() as Element[]);
}

/* -------------------------------------------------------------------------- */
/* Images                                                                     */
/* -------------------------------------------------------------------------- */

function extensionFor(url: string, contentType?: string | null): string {
  const fromType = contentType?.split("/")[1]?.split(";")[0]?.trim().toLowerCase();
  if (fromType && ["jpeg", "jpg", "png", "webp", "avif"].includes(fromType)) {
    return fromType === "jpeg" ? "jpg" : fromType;
  }
  const match = (url.split("?")[0] ?? "").match(/\.(jpe?g|png|webp|avif)$/i);
  return match?.[1]?.toLowerCase().replace("jpeg", "jpg") ?? "jpg";
}

async function downloadImage(url: string, $el: CheerioNode, captionData: {
  alt: string;
  caption: string | null;
  credit: string | null;
  creditUrl: string | null;
}): Promise<DownloadedImage> {
  imageCounter += 1;
  const ref = `__MEDIA_${imageCounter}__`;
  const entry: DownloadedImage = {
    ref,
    file: null,
    sourceUrl: url,
    ...captionData,
    width: null,
    height: null,
    downloaded: false,
  };

  const width = Number.parseInt($el.attr("width") ?? "", 10);
  const height = Number.parseInt($el.attr("height") ?? "", 10);
  if (Number.isFinite(width) && width > 0) entry.width = width;
  if (Number.isFinite(height) && height > 0) entry.height = height;

  const offline = process.argv.includes("--offline");

  try {
    if (offline) throw new Error("offline mode");
    const res = await fetch(url, {
      headers: {
        "user-agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36",
        accept: "image/avif,image/webp,image/jpeg,image/png,image/*;q=0.8",
        referer: SOURCE_URL,
      },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const contentType = res.headers.get("content-type");
    if (!contentType?.startsWith("image/")) throw new Error(`Unexpected content type ${contentType}`);
    const buffer = Buffer.from(await res.arrayBuffer());
    if (buffer.length < 1024) throw new Error("Response too small to be an image");

    const ext = extensionFor(url, contentType);
    const hash = createHash("sha1").update(url).digest("hex").slice(0, 10);
    const file = `legacy-${String(imageCounter).padStart(2, "0")}-${hash}.${ext}`;
    await mkdir(MEDIA_DIR, { recursive: true });
    await writeFile(path.join(MEDIA_DIR, file), buffer);

    entry.file = `content/media/legacy/${file}`;
    entry.downloaded = true;
  } catch (error) {
    entry.error = error instanceof Error ? error.message : String(error);
    warnings.push(`Image not downloaded (${url}): ${entry.error}`);
  }

  downloaded.push(entry);
  return entry;
}

function parseCaption($: CheerioAPI, $fig: CheerioNode) {
  const $caption = $fig.find("figcaption").first();
  const $link = $caption.find("a").last();
  const credit = cleanText($link.text()) || null;
  const creditUrl = absolute($link.attr("href"));

  const clone = $caption.clone();
  clone.find("a").remove();
  let caption = cleanText(clone.text());
  caption = caption
    .replace(/\s*(Photo|Photograph|Source|Image|Video preview|Screengrab)\s*:\s*$/i, "")
    .replace(/\s*[·|]\s*$/, "")
    .replace(/^\s*[:·|]\s*/, "")
    .replace(/\s{2,}/g, " ")
    .trim();

  if (!caption) caption = credit ?? "";
  return { caption: caption || null, credit, creditUrl };
}

async function figureNode($: CheerioAPI, $fig: CheerioNode): Promise<RichTextNode | null> {
  const $img = $fig.find("img").first();
  const raw = $img.attr("src");
  const url = absolute(raw);
  if (!url) {
    warnings.push("Figure without a resolvable image URL");
    return null;
  }

  const { caption, credit, creditUrl } = parseCaption($, $fig);
  const altRaw = cleanText($img.attr("alt") ?? "");
  const alt = altRaw || caption || "Editorial photograph";

  const image = await downloadImage(url, $img, { alt, caption, credit, creditUrl });

  // YouTube thumbnails become privacy-enhanced embeds instead of still images.
  const youtubeMatch = url.match(/i\.ytimg\.com\/vi\/([A-Za-z0-9_-]{6,20})\//);
  if (youtubeMatch) {
    return {
      type: "embed",
      attrs: {
        provider: "youtube",
        url: `https://www.youtube.com/watch?v=${youtubeMatch[1]}`,
        title: caption ?? "Video",
        caption: caption ?? "",
      },
    };
  }

  return {
    type: "figure",
    attrs: {
      src: image.ref,
      srcSet: "",
      sizes: "(min-width: 1024px) 720px, 100vw",
      width: image.width,
      height: image.height,
      alt,
      caption: caption ?? "",
      credit: credit ?? "",
      creditUrl: creditUrl ?? "",
      mediaId: "",
      imageRef: image.ref,
      sourceUrl: url,
    },
  };
}

/* -------------------------------------------------------------------------- */
/* Blocks                                                                     */
/* -------------------------------------------------------------------------- */

function paragraph($: CheerioAPI, $el: CheerioNode): RichTextNode | null {
  const content = inline($, $el);
  if (!content.length) return null;
  return { type: "paragraph", content };
}

function heading($: CheerioAPI, $el: CheerioNode): RichTextNode | null {
  const level = Math.min(3, Math.max(2, Number.parseInt(($el[0]?.tagName ?? "h2").replace("h", ""), 10) || 2));
  const content = inline($, $el);
  if (!content.length) return null;
  return { type: "heading", attrs: { level }, content };
}

function statsNode($: CheerioAPI, $el: CheerioNode): RichTextNode | null {
  const items: StatItem[] = [];
  $el.children("div").each((_, div) => {
    const $div = $(div);
    const value = cleanText($div.find("strong").first().text());
    if (!value) return;
    const label = cleanText(
      $div.find("b").first().text() || $div.find("span").first().text() || $div.text(),
    );
    const note = cleanText($div.find("small").first().text());
    items.push({ value, label: label || "Figure", ...(note ? { note } : {}) });
  });
  if (!items.length) return null;
  return { type: "stats", attrs: { items, title: "" } };
}

function surveyNode($: CheerioAPI, $section: CheerioNode): RichTextNode[] {
  const nodes: RichTextNode[] = [];
  const $grid = $section.find(".survey-grid").first();
  const items: StatItem[] = [];

  $grid.children("div").each((_, div) => {
    const $div = $(div);
    const value = cleanText($div.find("strong").first().text());
    if (!value) return;
    const label = cleanText($div.find("b").first().text() || $div.find("span").first().text());
    const note = cleanText($div.find("small").first().text());
    items.push({ value, label: label || "Poll figure", ...(note ? { note } : {}) });
  });

  if (items.length) nodes.push({ type: "stats", attrs: { items, title: "Citizen poll snapshot" } });

  return nodes;
}

async function parseChildren($: CheerioAPI, $parent: CheerioNode): Promise<RichTextNode[]> {
  const out: RichTextNode[] = [];
  const children = $parent.children().toArray();

  for (const child of children) {
    const $el = $(child) as CheerioNode;
    const tag = child.tagName?.toLowerCase();
    if (!tag) continue;

    if ($el.is("h2, h3, h4")) {
      const node = heading($, $el);
      if (node) out.push(node);
      continue;
    }
    if ($el.is("p")) {
      if ($el.hasClass("kicker") || $el.hasClass("note")) {
        if ($el.hasClass("note")) {
          const node = paragraph($, $el);
          if (node) out.push(node);
        }
        continue;
      }
      const node = paragraph($, $el);
      if (node) out.push(node);
      continue;
    }
    if ($el.is("figure")) {
      const node = await figureNode($, $el);
      if (node) out.push(node);
      continue;
    }
    if ($el.is(".numbers")) {
      const node = statsNode($, $el);
      if (node) out.push(node);
      continue;
    }
    if ($el.is(".survey-grid")) {
      // Rendered from the structured survey node; do not walk its raw spans.
      continue;
    }
    if ($el.is("section.survey")) {
      out.push(...(await surveyNode($, $el)));
      const $rest = $el.clone();
      $rest.find(".survey-grid").remove();
      out.push(...(await parseChildren($, $rest)));
      continue;
    }
    if ($el.is("section#sources, section.sources")) {
      const node = heading($, $el.find("h2").first() as CheerioNode);
      if (node) out.push(node);
      const $list = $el.find("ol").first();
      const listItems: RichTextNode[] = [];
      $list.children("li").each((_, li) => {
        const content = inline($, $(li) as CheerioNode);
        if (content.length) listItems.push({ type: "listItem", content: [{ type: "paragraph", content }] });
      });
      $el.children("p").each((_, p) => {
        const $p = $(p) as CheerioNode;
        if ($p.hasClass("note")) return;
        const node = paragraph($, $p);
        if (node) out.push(node);
      });
      if (listItems.length) out.push({ type: "orderedList", content: listItems });
      $el.children("p.note").each((_, p) => {
        const node = paragraph($, $(p) as CheerioNode);
        if (node) out.push(node);
      });
      continue;
    }
    if ($el.is("blockquote")) {
      out.push({ type: "blockquote", content: await parseChildren($, $el) });
      continue;
    }
    if ($el.is("ul, ol")) {
      const listItems: RichTextNode[] = [];
      $el.children("li").each((_, li) => {
        const content = inline($, $(li) as CheerioNode);
        if (content.length) listItems.push({ type: "listItem", content: [{ type: "paragraph", content }] });
      });
      if (listItems.length) {
        out.push({ type: $el.is("ol") ? "orderedList" : "bulletList", content: listItems });
      }
      continue;
    }
    if ($el.is("div")) {
      out.push(...(await parseChildren($, $el)));
      continue;
    }

    const text = cleanText($el.text());
    if (text) {
      warnings.push(`Unmapped <${tag}> kept as paragraph: ${text.slice(0, 60)}`);
      out.push({ type: "paragraph", content: [{ type: "text", text }] });
    }
  }

  return out;
}

/* -------------------------------------------------------------------------- */
/* Main                                                                       */
/* -------------------------------------------------------------------------- */

async function main() {
  let html: string;
  if (existsSync(RAW_HTML) || process.argv.includes("--offline")) {
    html = await readFile(RAW_HTML, "utf8");
  } else {
    const res = await fetch(SOURCE_URL, {
      headers: { "user-agent": "SautiMtaaniNewsImporter/1.0 (editorial migration)" },
    });
    if (!res.ok) throw new Error(`Failed to fetch legacy article: HTTP ${res.status}`);
    html = await res.text();
    await mkdir(path.dirname(RAW_HTML), { recursive: true });
    await writeFile(RAW_HTML, html, "utf8");
  }

  const $ = cheerio.load(html);
  const $article = $("article#article").first();
  if (!$article.length) throw new Error("Could not find article#article in the archived HTML");

  const headline = cleanText($article.find("h1").first().text());
  const standfirst = cleanText($article.find("p.standfirst").first().text());
  const kicker = cleanText($article.find("p.kicker").first().text());
  const byline = cleanText($article.find("div.byline").first().text());
  const disclosure = cleanText($("footer small").first().text());

  // Remove chrome before walking the body.
  $article.find(".share, #manual, .byline, p.kicker, h1, p.standfirst").remove();

  const content = await parseChildren($, $article);

  const doc: RichTextDoc = { type: "doc", content };

  const payload = {
    importedAt: new Date().toISOString(),
    sourceUrl: SOURCE_URL,
    kicker,
    headline,
    standfirst,
    byline,
    disclosure,
    doc,
    images: downloaded,
    warnings,
  };

  await writeFile(OUT_FILE, JSON.stringify(payload, null, 2), "utf8");

  const counts = content.reduce<Record<string, number>>((acc, node) => {
    acc[node.type] = (acc[node.type] ?? 0) + 1;
    return acc;
  }, {});

  console.log(`Wrote ${OUT_FILE}`);
  console.log(`Blocks: ${JSON.stringify(counts)}`);
  console.log(`Images: ${downloaded.filter((image) => image.downloaded).length}/${downloaded.length} downloaded`);
  if (warnings.length) {
    console.log(`Warnings: ${warnings.length}`);
    for (const warning of warnings.slice(0, 20)) console.log(`  - ${warning}`);
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
