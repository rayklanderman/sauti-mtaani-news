import type { RichTextDoc, RichTextNode } from "@/lib/types";
import { absoluteUrl } from "@/lib/site";

const ALLOWED_PROTOCOLS = new Set(["http:", "https:", "mailto:", "tel:"]);

/** Only absolute http(s), mailto, tel and root-relative URLs pass through. */
export function safeHref(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const value = raw.trim();
  if (!value) return null;
  if (value.startsWith("/") && !value.startsWith("//")) return value;
  if (value.startsWith("#")) return value;
  try {
    const url = new URL(value);
    if (!ALLOWED_PROTOCOLS.has(url.protocol)) return null;
    return url.toString();
  } catch {
    return null;
  }
}

export function isExternalUrl(href: string): boolean {
  return /^https?:\/\//i.test(href);
}

const YOUTUBE_HOSTS = new Set([
  "www.youtube.com",
  "youtube.com",
  "m.youtube.com",
  "youtu.be",
  "www.youtube-nocookie.com",
]);

const VIMEO_HOSTS = new Set(["vimeo.com", "www.vimeo.com", "player.vimeo.com"]);

export function embeddableFrameUrl(raw: string): string | null {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (url.protocol !== "https:") return null;

  if (YOUTUBE_HOSTS.has(url.hostname)) {
    let id = "";
    if (url.hostname === "youtu.be") id = url.pathname.replace(/^\//, "").split("/")[0] ?? "";
    else if (url.pathname.startsWith("/embed/")) id = url.pathname.split("/")[2] ?? "";
    else if (url.pathname.startsWith("/shorts/")) id = url.pathname.split("/")[2] ?? "";
    else id = url.searchParams.get("v") ?? "";
    if (!/^[\w-]{6,20}$/.test(id)) return null;
    return `https://www.youtube-nocookie.com/embed/${id}?rel=0`;
  }

  if (VIMEO_HOSTS.has(url.hostname)) {
    const id = url.pathname.replace(/^\//, "").split("/")[0] ?? "";
    if (!/^\d{5,12}$/.test(id)) return null;
    return `https://player.vimeo.com/video/${id}`;
  }

  return null;
}

export function embedProvider(raw: string): "youtube" | "vimeo" | "x" | "facebook" | "instagram" | "other" {
  try {
    const host = new URL(raw).hostname.replace(/^www\./, "");
    if (host.endsWith("youtube.com") || host === "youtu.be") return "youtube";
    if (host.endsWith("vimeo.com")) return "vimeo";
    if (host === "x.com" || host === "twitter.com") return "x";
    if (host.endsWith("facebook.com")) return "facebook";
    if (host.endsWith("instagram.com")) return "instagram";
    return "other";
  } catch {
    return "other";
  }
}

/* -------------------------------------------------------------------------- */
/* HTML serialisation — used for RSS, e-mail digests and stored excerpts.      */
/* The public article body is rendered from JSON, never from this HTML.        */
/* -------------------------------------------------------------------------- */

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function renderMarks(text: string, node: RichTextNode): string {
  let out = escapeHtml(text);
  const marks = node.marks ?? [];
  for (const mark of marks) {
    if (mark.type === "bold") out = `<strong>${out}</strong>`;
    else if (mark.type === "italic") out = `<em>${out}</em>`;
    else if (mark.type === "underline") out = `<u>${out}</u>`;
    else if (mark.type === "strike") out = `<s>${out}</s>`;
    else if (mark.type === "code") out = `<code>${out}</code>`;
    else if (mark.type === "link") {
      const href = safeHref(mark.attrs?.href);
      if (href) out = `<a href="${escapeHtml(href)}" rel="noopener noreferrer">${out}</a>`;
    }
  }
  return out;
}

function inlineToHtml(nodes: RichTextNode[] | undefined): string {
  if (!nodes) return "";
  return nodes
    .map((node) => {
      if (node.type === "text") return renderMarks(node.text ?? "", node);
      if (node.type === "hardBreak") return "<br />";
      if (node.type === "embed") return "";
      if (node.content) return inlineToHtml(node.content);
      return "";
    })
    .join("");
}

function renderNode(node: RichTextNode): string {
  switch (node.type) {
    case "paragraph": {
      const inner = inlineToHtml(node.content);
      return inner.trim() ? `<p>${inner}</p>` : "";
    }
    case "heading": {
      const level = Math.min(3, Math.max(2, Number(node.attrs?.level ?? 2)));
      return `<h${level}>${inlineToHtml(node.content)}</h${level}>`;
    }
    case "evidenceCard":
      return "<aside data-evidence-card>" + (node.content ?? []).map(renderNode).join("") + "</aside>";
    case "blockquote":
      return `<blockquote>${(node.content ?? []).map(renderNode).join("")}</blockquote>`;
    case "pullquote": {
      const attribution = typeof node.attrs?.attribution === "string" ? node.attrs.attribution : "";
      return `<blockquote class="pullquote"><p>${inlineToHtml(node.content)}</p>${
        attribution ? `<footer>${escapeHtml(attribution)}</footer>` : ""
      }</blockquote>`;
    }
    case "bulletList":
      return `<ul>${(node.content ?? []).map(renderNode).join("")}</ul>`;
    case "orderedList":
      return `<ol>${(node.content ?? []).map(renderNode).join("")}</ol>`;
    case "listItem":
      return `<li>${(node.content ?? []).map(renderNode).join("")}</li>`;
    case "horizontalRule":
      return "<hr />";
    case "codeBlock":
      return `<pre><code>${escapeHtml(inlineToHtml(node.content))}</code></pre>`;
    case "figure": {
      const src = safeHref(node.attrs?.src);
      if (!src) return "";
      const alt = typeof node.attrs?.alt === "string" ? node.attrs.alt : "";
      const caption = typeof node.attrs?.caption === "string" ? node.attrs.caption : "";
      const credit = typeof node.attrs?.credit === "string" ? node.attrs.credit : "";
      return `<figure><img src="${escapeHtml(absoluteUrl(src))}" alt="${escapeHtml(alt)}" />${
        caption || credit
          ? `<figcaption>${escapeHtml(caption)}${
              credit ? ` <span class="credit">${escapeHtml(credit)}</span>` : ""
            }</figcaption>`
          : ""
      }</figure>`;
    }
    case "table": {
      const rows = (node.content ?? []).map(renderNode).join("");
      return `<table>${rows}</table>`;
    }
    case "tableRow":
      return `<tr>${(node.content ?? []).map(renderNode).join("")}</tr>`;
    case "tableHeader":
      return `<th>${(node.content ?? []).map(renderNode).join("")}</th>`;
    case "tableCell":
      return `<td>${(node.content ?? []).map(renderNode).join("")}</td>`;
    case "embed": {
      const url = safeHref(node.attrs?.url);
      const title = typeof node.attrs?.title === "string" ? node.attrs.title : "Embedded media";
      if (!url) return "";
      return `<p class="embed"><a href="${escapeHtml(url)}" rel="noopener noreferrer">${escapeHtml(title)}</a></p>`;
    }
    case "stats": {
      const items = (node.attrs?.items ?? []) as { value?: string; label?: string; note?: string }[];
      const cells = items
        .map(
          (item) =>
            `<div><strong>${escapeHtml(item.value ?? "")}</strong><span>${escapeHtml(item.label ?? "")}</span></div>`,
        )
        .join("");
      return `<div class="stats">${cells}</div>`;
    }
    default:
      return (node.content ?? []).map(renderNode).join("");
  }
}

export function docToHtml(doc: RichTextDoc | null | undefined): string {
  if (!doc?.content) return "";
  return doc.content.map(renderNode).join("\n");
}

/** Minimal first-paragraph extractor for card summaries. */
export function firstParagraph(doc: RichTextDoc | null | undefined): string {
  if (!doc?.content) return "";
  for (const node of doc.content) {
    if (node.type === "paragraph") {
      const text = inlineToHtml(node.content).replace(/<[^>]+>/g, "").trim();
      if (text) return text;
    }
  }
  return "";
}
