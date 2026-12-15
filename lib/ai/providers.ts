import { aiConfig } from "./config";

export interface SearchHit {
  url: string;
  title: string;
  description: string | null;
  markdown: string | null;
  publishedAt: string | null;
}

export interface ImageHit {
  imageUrl: string;
  pageUrl: string | null;
  title: string | null;
  width: number | null;
  height: number | null;
}

const TIMEOUT_MS = 30_000;

async function fetchJson(url: string, init: RequestInit, label: string): Promise<Record<string, unknown>> {
  // Retry transient provider errors (Groq/Firecrawl return 429 under load);
  // timeouts are not retried so one slow call cannot eat the whole budget.
  for (let attempt = 0; attempt < 3; attempt += 1) {
    let response: Response;
    try {
      response = await fetch(url, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) });
    } catch {
      throw new Error(`${label} request failed (network or timeout).`);
    }
    if (response.ok) {
      return (await response.json()) as Record<string, unknown>;
    }
    if ((response.status === 429 || response.status >= 500) && attempt < 2) {
      await new Promise((resolve) => setTimeout(resolve, 1_000 * (attempt + 1)));
      continue;
    }
    throw new Error(`${label} failed with HTTP ${response.status}.`);
  }
  throw new Error(`${label} failed.`);
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : {};
}

function asString(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

/** SSRF guard for any URL the server is asked to fetch directly. */
export function assertPublicUrl(raw: string): URL {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new Error("Invalid URL.");
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") throw new Error("Only http(s) URLs are allowed.");
  if (url.username || url.password) throw new Error("URLs with credentials are not allowed.");
  const host = url.hostname.toLowerCase();
  if (
    host === "localhost" ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host === "169.254.169.254" ||
    host === "metadata.google.internal"
  ) {
    throw new Error("Private or internal addresses are not allowed.");
  }
  const ipv4 = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4) {
    const [a, b] = [Number(ipv4[1]), Number(ipv4[2])];
    if (a === 10 || a === 127 || a === 0 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 169 && b === 254)) {
      throw new Error("Private network addresses are not allowed.");
    }
  }
  if (host.startsWith("[") || host.includes(":")) throw new Error("IPv6 literal hosts are not allowed.");
  return url;
}

export async function firecrawlSearch(query: string, limit: number, days: number): Promise<SearchHit[]> {
  const key = aiConfig().firecrawlApiKey;
  if (!key) throw new Error("Firecrawl is not configured.");
  const body = await fetchJson(
    "https://api.firecrawl.dev/v2/search",
    {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        query,
        sources: ["web", "news"],
        limit,
        country: "KE",
        tbs: `qdr:d${Math.max(1, Math.min(90, days))}`,
        scrapeOptions: { formats: ["markdown"], onlyMainContent: true },
      }),
    },
    "Firecrawl search",
  );
  const data = asRecord(body.data);
  const rows = [...(Array.isArray(data.web) ? data.web : []), ...(Array.isArray(data.news) ? data.news : [])];
  const hits: SearchHit[] = [];
  for (const row of rows) {
    const hit = asRecord(row);
    const url = asString(hit.url);
    if (!url) continue;
    try {
      assertPublicUrl(url);
    } catch {
      continue;
    }
    hits.push({
      url,
      title: asString(hit.title) ?? url,
      description: asString(hit.description),
      markdown: asString(hit.markdown),
      publishedAt: asString(hit.publishedAt) ?? asString(hit.date),
    });
  }
  const seen = new Set<string>();
  return hits.filter((hit) => (seen.has(hit.url) ? false : (seen.add(hit.url), true)));
}

export async function firecrawlImages(query: string, limit: number): Promise<ImageHit[]> {
  const key = aiConfig().firecrawlApiKey;
  if (!key || limit === 0) return [];
  const body = await fetchJson(
    "https://api.firecrawl.dev/v2/search",
    {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ query: `${query} larger:1200x675`, sources: ["images"], limit, country: "KE" }),
    },
    "Firecrawl image search",
  );
  const images = asRecord(body.data).images;
  if (!Array.isArray(images)) return [];
  const hits: ImageHit[] = [];
  for (const row of images) {
    const hit = asRecord(row);
    const imageUrl = asString(hit.imageUrl);
    if (!imageUrl) continue;
    try {
      assertPublicUrl(imageUrl);
    } catch {
      continue;
    }
    hits.push({
      imageUrl,
      pageUrl: asString(hit.url),
      title: asString(hit.title),
      width: typeof hit.imageWidth === "number" ? hit.imageWidth : null,
      height: typeof hit.imageHeight === "number" ? hit.imageHeight : null,
    });
  }
  return hits;
}

export interface GroqResult<T> {
  data: T;
  totalTokens: number;
}

export async function groqJson<T>(system: string, user: string): Promise<GroqResult<T>> {
  const config = aiConfig();
  if (!config.groqApiKey) throw new Error("Groq is not configured.");
  const body = await fetchJson(
    "https://api.groq.com/openai/v1/chat/completions",
    {
      method: "POST",
      headers: { Authorization: `Bearer ${config.groqApiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: config.model,
        messages: [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
        response_format: { type: "json_object" },
        temperature: 0.2,
      }),
    },
    "Groq",
  );
  const choices = Array.isArray(body.choices) ? body.choices : [];
  const content = asString(asRecord(choices[0]).message && asRecord(asRecord(choices[0]).message).content);
  if (!content) throw new Error("Groq returned an empty response.");
  const usage = asRecord(body.usage);
  const totalTokens = typeof usage.total_tokens === "number" ? usage.total_tokens : 0;
  try {
    return { data: JSON.parse(content) as T, totalTokens };
  } catch {
    throw new Error("Groq returned invalid JSON.");
  }
}
