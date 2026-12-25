const ALLOWED_PROTOCOLS = new Set(["http:", "https:", "mailto:", "tel:"]);

/** Returns a safe href or null. Blocks javascript:, data:, vbscript: and obfuscation. */
export function safeHref(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const raw = value.trim();
  if (!raw) return null;
  if (raw.startsWith("/") && !raw.startsWith("//")) return raw;
  if (raw.startsWith("#")) return raw;
  try {
    const url = new URL(raw);
    if (!ALLOWED_PROTOCOLS.has(url.protocol)) return null;
    return url.toString();
  } catch {
    return null;
  }
}

export function isExternalHref(href: string): boolean {
  return /^https?:\/\//i.test(href) || href.startsWith("mailto:") || href.startsWith("tel:");
}

export function extractYouTubeId(value: string): string | null {
  try {
    const url = new URL(value);
    const host = url.hostname.replace(/^www\./, "");
    if (host === "youtu.be") return validateId(url.pathname.slice(1));
    if (host === "youtube.com" || host === "m.youtube.com" || host === "music.youtube.com") {
      if (url.pathname === "/watch") return validateId(url.searchParams.get("v"));
      const match = url.pathname.match(/^\/(?:embed|shorts|live)\/([A-Za-z0-9_-]{6,20})/);
      if (match) return validateId(match[1]);
    }
    if (host === "youtube-nocookie.com") {
      const match = url.pathname.match(/^\/embed\/([A-Za-z0-9_-]{6,20})/);
      if (match) return validateId(match[1]);
    }
    return null;
  } catch {
    return null;
  }
}

/** Builds a privacy-enhanced player URL with a validated YouTube start time. */
export function youtubeEmbedUrl(value: string): string | null {
  const id = extractYouTubeId(value);
  if (!id) return null;

  const { searchParams } = new URL(value);
  const time = searchParams.get("start") ?? searchParams.get("t");
  const seconds = time && /^\d+s?$/.test(time) ? Number.parseInt(time, 10) : 0;
  const base = `https://www.youtube-nocookie.com/embed/${id}`;
  return Number.isSafeInteger(seconds) && seconds > 0 ? `${base}?start=${seconds}` : base;
}

function validateId(value: string | null | undefined): string | null {
  if (!value) return null;
  return /^[A-Za-z0-9_-]{6,20}$/.test(value) ? value : null;
}

export function extractVimeoId(value: string): string | null {
  try {
    const url = new URL(value);
    if (!/(^|\.)vimeo\.com$/.test(url.hostname)) return null;
    const match = url.pathname.match(/(\d{6,12})/);
    return match ? (match[1] ?? null) : null;
  } catch {
    return null;
  }
}

export function youtubeThumbnail(id: string): string {
  return `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
}

/** Validates outbound poll / civic links so the CMS cannot inject arbitrary schemes. */
export function validateCivicUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && /(^|\.)sautimtaani\.site$/.test(url.hostname);
  } catch {
    return false;
  }
}
