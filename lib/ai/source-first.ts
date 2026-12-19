import { load } from "cheerio";

import { normalizeUrl } from "./editorial";
import { hasArticleEvidence } from "./newsroom";
import { assertPublicUrl, firecrawlReadSource, type ImageHit, type SearchHit } from "./providers";

export type SourcePlatform = "x" | "facebook" | "instagram" | "youtube" | "pdf" | "web";
export interface SubmittedSource extends SearchHit {
  originalUrl: string;
  platform: SourcePlatform;
  attachmentPage?: string | null;
  retrieval: "public-page" | "public-embed" | "public-metadata" | "editor-text" | "unavailable";
}

function site(host: string, domain: string): boolean {
  return host === domain || host.endsWith("." + domain);
}

export function sourcePlatform(url: URL): SourcePlatform {
  const host = url.hostname;
  if (site(host, "x.com") || site(host, "twitter.com")) return "x";
  if (site(host, "facebook.com") || site(host, "fb.watch")) return "facebook";
  if (site(host, "instagram.com")) return "instagram";
  if (site(host, "youtube.com") || site(host, "youtu.be")) return "youtube";
  return /\.pdf$/i.test(url.pathname) ? "pdf" : "web";
}

export function sourceIdentity(value: string): string {
  try {
    const url = new URL(value);
    if (sourcePlatform(url) === "x") {
      const id = url.pathname.match(/\/status(?:es)?\/(\d+)/i)?.[1];
      if (id) return "x:" + id;
    }
    if (sourcePlatform(url) === "facebook") {
      const id = url.pathname.match(/\/(?:posts|videos|reel)\/([^/]+)/i)?.[1] ?? url.searchParams.get("story_fbid");
      if (id) return "facebook:" + id;
    }
    if (sourcePlatform(url) === "youtube") {
      const id = url.searchParams.get("v") ?? (url.hostname === "youtu.be" ? url.pathname.slice(1) : null);
      if (id) return "youtube:" + id;
    }
  } catch {
    return normalizeUrl(value);
  }
  return normalizeUrl(value);
}

export function submittedLinks(instruction: string): string[] {
  return [...new Set((instruction.match(/https?:\/\/[^\s<>()"'”]+/gi) ?? []).flatMap((value) => {
    try {
      return [assertPublicUrl(value.replace(/[.,;!?]+$/, "")).href];
    } catch {
      return [];
    }
  }))];
}

function socialCanonical(url: URL): URL {
  const platform = sourcePlatform(url);
  if (platform === "x" && /\/status(?:es)?\/\d+/i.test(url.pathname)) {
    const status = url.pathname.match(/^\/[^/]+\/status(?:es)?\/\d+/i)?.[0]
      ?? url.pathname.match(/\/status(?:es)?\/(\d+)/i)?.[0];
    if (status) return new URL(status, "https://x.com");
  }
  if (platform === "facebook" || platform === "instagram") {
    const canonical = new URL(url);
    for (const key of ["rdid", "share_url", "mibextid", "igsh", "fbclid", "ref", "refid"]) canonical.searchParams.delete(key);
    canonical.hash = "";
    return canonical;
  }
  return url;
}

async function publicRequest(url: URL, accept: string): Promise<Response> {
  return fetch(url, {
    redirect: "manual",
    signal: AbortSignal.timeout(8_000),
    headers: { Accept: accept },
    cache: "no-store",
  });
}

async function canonicalShare(original: URL): Promise<URL> {
  if (original.protocol !== "https:" || original.port
    || !["www.facebook.com", "facebook.com", "m.facebook.com"].includes(original.hostname)
    || !/^\/share\//.test(original.pathname)) return socialCanonical(original);

  let current = original;
  for (let i = 0; i < 3; i += 1) {
    const response = await publicRequest(current, "text/html").catch(() => null);
    const location = response?.headers.get("location");
    await response?.body?.cancel().catch(() => undefined);
    if (!location || !response || response.status < 300 || response.status >= 400) break;
    const next = new URL(location, current);
    if (next.protocol !== "https:" || next.port || next.username || next.password
      || !["www.facebook.com", "facebook.com", "m.facebook.com"].includes(next.hostname)) break;
    if (/\/(?:posts|videos|reel)\//i.test(next.pathname) || next.pathname === "/story.php") return socialCanonical(next);
    if (!/^\/share\//.test(next.pathname)) break;
    current = next;
  }
  return socialCanonical(original);
}

function textOf(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

async function embedEvidence(url: URL, platform: SourcePlatform): Promise<(Partial<SearchHit> & { attachmentPage?: string }) | null> {
  const endpoint = platform === "x" ? "https://publish.x.com/oembed"
    : platform === "facebook" ? "https://graph.facebook.com/v27.0/oembed_post"
      : platform === "instagram" ? "https://graph.facebook.com/v27.0/instagram_oembed"
        : platform === "youtube" ? "https://www.youtube.com/oembed" : null;
  if (!endpoint) return null;
  const request = new URL(endpoint);
  request.searchParams.set("url", url.href);
  request.searchParams.set("omit_script", "true");
  const response = await publicRequest(request, "application/json");
  if (!response.ok || Number(response.headers.get("content-length")) > 300_000) return null;
  const raw = await response.text();
  if (raw.length > 300_000) return null;
  const data = JSON.parse(raw) as Record<string, unknown>;
  const $ = load(textOf(data.html) ?? "");
  const photosLinked = platform === "x" && $("blockquote p a").toArray().some((node) => /^pic\.twitter\.com\/[a-z\d]+$/i.test($(node).text().trim())
    && /^https:\/\/t\.co\/[a-z\d]+$/i.test($(node).attr("href") ?? ""));
  if (photosLinked) $("blockquote p a").filter((_, node) => $(node).text().startsWith("pic.twitter.com/")).remove();
  const body = $("blockquote p").map((_, el) => $(el).text().trim()).get().filter(Boolean).join("\n");
  const author = textOf(data.author_name);
  const headline = textOf(data.title);
  const date = $("blockquote time").attr("datetime") ?? $("blockquote a").last().text().trim() ?? null;
  const photos: ImageHit[] = [];
  const thumbnail = textOf(data.thumbnail_url);
  if (thumbnail) {
    try {
      photos.push({ imageUrl: assertPublicUrl(thumbnail).href, pageUrl: url.href, title: headline, width: null, height: null });
    } catch {
      // Ignore an unusable thumbnail.
    }
  }
  return { title: headline ?? author ?? url.href, author, markdown: platform === "youtube" ? null : body || null, publishedAt: date, photos, ...(photosLinked ? { attachmentPage: url.href + "/photo/1" } : {}) };
}

async function facebookPublicMetadata(url: URL): Promise<Partial<SearchHit> | null> {
  if (url.protocol !== "https:" || url.port || !["www.facebook.com", "facebook.com", "m.facebook.com"].includes(url.hostname)
    || !/\/(?:posts|videos|reel)\//.test(url.pathname) && url.pathname !== "/story.php") return null;
  const response = await publicRequest(url, "text/html");
  const reader = response.body?.getReader();
  if (!response.ok || !reader) return null;
  const decoder = new TextDecoder();
  let html = "";
  try {
    while (html.length < 320_000 && !html.includes("</head>")) {
      const next = await reader.read();
      if (next.done) break;
      html += decoder.decode(next.value, { stream: true });
    }
  } finally {
    await reader.cancel().catch(() => undefined);
  }
  const $ = load(html.slice(0, 320_000));
  const descriptor = $('meta[property="og:description"]').attr("content")?.trim() ?? null;
  const author = $('meta[property="og:title"]').attr("content")?.trim() ?? null;
  if (!author || !descriptor || /log in|sign up|join facebook/i.test(author) || !hasArticleEvidence(descriptor)) return null;
  const photos: ImageHit[] = [];
  $('meta[property="og:image"]').each((_, el) => {
    const raw = $(el).attr("content");
    if (!raw || photos.length >= 6) return;
    try {
      photos.push({ imageUrl: assertPublicUrl(raw).href, pageUrl: url.href, title: author + " · post image", width: null, height: null });
    } catch {
      // No usable image was supplied by this tag.
    }
  });
  return { title: author, author, markdown: descriptor, publishedAt: $('meta[property="article:published_time"]').attr("content") ?? null, photos };
}

export async function retrieveSubmittedSource(originalUrl: string, pasted?: string, signal?: AbortSignal): Promise<SubmittedSource> {
  const submitted = assertPublicUrl(originalUrl);
  const canonical = await canonicalShare(submitted);
  const platform = sourcePlatform(canonical);
  const [page, embed, metadata] = await Promise.all([
    firecrawlReadSource(canonical.href, signal).catch(() => null),
    embedEvidence(canonical, platform).catch(() => null),
    platform === "facebook" ? facebookPublicMetadata(canonical).catch(() => null) : null,
  ]);
  const xPostId = platform === "x" ? /^x:(\d+)$/.exec(sourceIdentity(canonical.href))?.[1] : undefined;
  const knownPhotos = [...(page?.photos ?? []), ...(embed?.photos ?? []), ...(metadata?.photos ?? [])];
  const xPhoto = ({ imageUrl }: ImageHit) => /^https:\/\/pbs\.twimg\.com\/media\//i.test(imageUrl);
  const rendered = xPostId && embed?.attachmentPage && !knownPhotos.some(xPhoto) && !signal?.aborted
    ? await firecrawlReadSource("https://platform.twitter.com/embed/Tweet.html?id=" + xPostId, signal, true).catch(() => null) : null;
  const photos = platform === "x"
    ? [...knownPhotos, ...(rendered?.photos ?? [])].filter(xPhoto).map((image) => ({
      ...image, pageUrl: canonical.href, title: (embed?.author ?? page?.author ?? "X") + " post photograph",
      altText: image.altText && !/^image$/i.test(image.altText) ? image.altText : null,
    }))
    : knownPhotos;
  const validPage = hasArticleEvidence(page?.markdown ?? null);
  const validEmbed = hasArticleEvidence(embed?.markdown ?? null);
  const editorText = pasted?.trim() || null;
  const retrieval = validPage ? "public-page" : validEmbed ? "public-embed" : metadata ? "public-metadata" : editorText ? "editor-text" : "unavailable";
  const markdown = validPage ? page!.markdown : validEmbed ? embed!.markdown! : metadata?.markdown ?? editorText;
  return {
    originalUrl,
    url: canonical.href,
    platform,
    retrieval,
    title: (validPage ? page?.title : null) ?? metadata?.title ?? embed?.title ?? canonical.href,
    author: embed?.author ?? metadata?.author ?? page?.author ?? null,
    description: page?.description ?? null,
    publishedAt: page?.publishedAt ?? embed?.publishedAt ?? metadata?.publishedAt ?? null,
    markdown: markdown?.slice(0, 7000) ?? null,
    photoUrl: platform === "x" ? photos[0]?.imageUrl ?? null : page?.photoUrl ?? null,
    attachmentPage: embed?.attachmentPage,
    photos: [...new Map(photos.map((photo) => [photo.imageUrl, photo])).values()],
  };
}

export function explicitSourceAnchor(hit: SearchHit, submitted: SubmittedSource[]): boolean {
  if (!hasArticleEvidence(hit.markdown)) return false;
  if (submitted.some((source) => sourceIdentity(source.url) === sourceIdentity(hit.url))) return true;
  const body = hit.markdown ?? "";
  return submitted.some((source) => {
    const key = sourceIdentity(source.url);
    if (body.includes(source.url) || body.includes(source.originalUrl)) return true;
    const postId = key.startsWith("x:") || key.startsWith("facebook:") ? key.split(":")[1] : null;
    if (postId && /^\d{8,}$/.test(postId) && body.includes(postId)) return true;
    const phrase = source.markdown?.replace(/\s+/g, " ").slice(0, 95);
    return Boolean(phrase && phrase.length >= 75 && body.replace(/\s+/g, " ").toLowerCase().includes(phrase.toLowerCase()));
  });
}
