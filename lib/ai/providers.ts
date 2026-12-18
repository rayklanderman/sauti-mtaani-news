import { aiConfig } from "./config";

export interface SearchHit {
  url: string;
  title: string;
  description: string | null;
  markdown: string | null;
  publishedAt: string | null;
  photoUrl?: string | null;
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
      const timeout = AbortSignal.timeout(TIMEOUT_MS);
      response = await fetch(url, { ...init, signal: init.signal ? AbortSignal.any([init.signal, timeout]) : timeout });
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

function readSearchHit(row: unknown): SearchHit | null {
  const hit = asRecord(row);
  const metadata = asRecord(hit.metadata);
  const url = asString(hit.url) ?? asString(metadata.sourceURL) ?? asString(metadata.url);
  if (!url) return null;

  let photoUrl = asString(metadata.ogImage) ?? asString(metadata.ogImageUrl);
  try {
    assertPublicUrl(url);
  } catch {
    return null;
  }
  if (photoUrl) {
    try {
      assertPublicUrl(photoUrl);
    } catch {
      photoUrl = null;
    }
  }
  return {
    url,
    title: asString(hit.title) ?? asString(metadata.title) ?? url,
    description: asString(hit.description) ?? asString(metadata.description),
    markdown: asString(hit.markdown),
    publishedAt: asString(hit.publishedAt) ?? asString(hit.date) ?? asString(metadata.publishedTime),
    photoUrl,
  };
}

export async function firecrawlReadSource(raw: string): Promise<SearchHit | null> {
  const url = assertPublicUrl(raw).href;
  const key = aiConfig().firecrawlApiKey;
  if (!key) throw new Error("Firecrawl is not configured.");
  const body = await fetchJson("https://api.firecrawl.dev/v2/scrape", {
    method: "POST",
    headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" },
    body: JSON.stringify({ url, formats: ["markdown"], onlyMainContent: true, timeout: 18_000 }),
    signal: AbortSignal.timeout(24_000),
  }, "Firecrawl source retrieval");
  const page = asRecord(body.data);
  const hit = readSearchHit({ url, ...page });
  return hit;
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
        timeout: 20_000,
      }),
      signal: AbortSignal.timeout(25_000),
    },
    "Firecrawl search",
  );
  const data = asRecord(body.data);
  const rows = [...(Array.isArray(data.web) ? data.web : []), ...(Array.isArray(data.news) ? data.news : [])];
  const hits = rows.flatMap((row) => readSearchHit(row) ?? []);
  const seen = new Set<string>();
  return hits.filter((hit) => (seen.has(hit.url) ? false : (seen.add(hit.url), true)));
}

function publicSourceLink(value: unknown): string | null {
  const url = asString(value);
  if (!url) return null;
  try {
    return assertPublicUrl(url).href;
  } catch {
    return null;
  }
}

export async function firecrawlImages(query: string, limit: number, days?: number): Promise<ImageHit[]> {
  const key = aiConfig().firecrawlApiKey;
  if (!key || limit === 0) return [];
  const body = await fetchJson(
    "https://api.firecrawl.dev/v2/search",
    {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ query, sources: ["images"], limit, country: "KE", ...(days ? { tbs: "qdr:d" + days } : {}) }),
      signal: AbortSignal.timeout(20_000),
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
      pageUrl: publicSourceLink(hit.url),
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

const OPENROUTER_BASE = "https://openrouter.ai/api/v1";
const FREE_ROUTER = "openrouter/free";
const CATALOG_TTL_MS = 60 * 60 * 1000;

interface OpenRouterModel {
  id: string;
  free: boolean;
  structuredOutput: boolean;
  vision: boolean;
  toolCalling: boolean;
}

let openRouterCatalog: { fetchedAt: number; models: OpenRouterModel[] } | undefined;

function isZeroPrice(value: unknown): boolean {
  return value === 0 || (typeof value === "string" && value.trim() !== "" && Number(value) === 0);
}

export async function discoverOpenRouterModels(forceRefresh = false): Promise<OpenRouterModel[]> {
  if (!forceRefresh && openRouterCatalog && Date.now() - openRouterCatalog.fetchedAt < CATALOG_TTL_MS) {
    return openRouterCatalog.models;
  }
  const body = await fetchJson(OPENROUTER_BASE + "/models", { method: "GET" }, "OpenRouter model catalog");
  if (!Array.isArray(body.data)) throw new Error("OpenRouter returned an invalid model catalog.");

  const models = body.data.flatMap((entry: unknown) => {
    const model = asRecord(entry);
    const id = asString(model.id);
    if (!id) return [];
    const prices = asRecord(model.pricing);
    const architecture = asRecord(model.architecture);
    const parameters: unknown[] = Array.isArray(model.supported_parameters) ? model.supported_parameters : [];
    const inputs: unknown[] = Array.isArray(architecture.input_modalities) ? architecture.input_modalities : [];
    return [{
      id,
      free: isZeroPrice(prices.prompt) && isZeroPrice(prices.completion) && Object.values(prices).every(isZeroPrice),
      structuredOutput: parameters.includes("response_format") || parameters.includes("structured_outputs"),
      vision: inputs.includes("image"),
      toolCalling: parameters.includes("tools"),
    }];
  });
  openRouterCatalog = { fetchedAt: Date.now(), models };
  return models;
}

export interface AiResult<T> extends GroqResult<T> {
  model: string;
  provider: "groq" | "openrouter";
}

async function openRouterJson<T>(system: string, user: string): Promise<AiResult<T>> {
  const config = aiConfig();
  if (!config.openrouterApiKey) throw new Error("OpenRouter is not configured.");
  const model = config.openrouterModel;

  if (config.openrouterFreeOnly && model !== FREE_ROUTER) {
    const catalog = await discoverOpenRouterModels();
    if (!catalog.some((entry) => entry.id === model && entry.free)) {
      throw new Error("The configured OpenRouter model could not be verified as free.");
    }
  }

  const body = await fetchJson(OPENROUTER_BASE + "/chat/completions", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + config.openrouterApiKey,
      "Content-Type": "application/json",
      "HTTP-Referer": "https://news.sautimtaani.site",
      "X-Title": "Sauti Mtaani News AI Publishing Studio",
    },
    body: JSON.stringify({
      model,
      messages: [{ role: "system", content: system }, { role: "user", content: user }],
      response_format: { type: "json_object" },
      temperature: 0.2,
      max_tokens: 4096,
      provider: {
        require_parameters: true,
        ...(config.openrouterFreeOnly ? { max_price: { prompt: 0, completion: 0, request: 0 } } : {}),
      },
    }),
  }, "OpenRouter");

  const choices = Array.isArray(body.choices) ? body.choices : [];
  const content = asString(asRecord(asRecord(choices[0]).message).content);
  if (!content) throw new Error("OpenRouter returned an empty response.");
  const usage = asRecord(body.usage);
  let data: T;
  try {
    data = JSON.parse(content) as T;
  } catch {
    throw new Error("OpenRouter returned invalid JSON.");
  }
  return {
    data,
    totalTokens: typeof usage.total_tokens === "number" ? usage.total_tokens : 0,
    model: asString(body.model) ?? model,
    provider: "openrouter",
  };
}

export async function aiJson<T>(
  system: string,
  user: string,
  options: { parse?: (value: unknown) => T } = {},
): Promise<AiResult<T>> {
  const config = aiConfig();
  const candidates: ("groq" | "openrouter")[] = config.provider === "auto" ? [] : [config.provider];
  if (config.provider === "auto") {
    if (config.groqApiKey) candidates.push("groq");
    if (config.openrouterApiKey) candidates.push("openrouter");
  }

  let lastError: unknown;
  for (const candidate of candidates) {
    try {
      const result: AiResult<T> = candidate === "groq"
        ? { ...(await groqJson<T>(system, user)), model: config.model, provider: "groq" }
        : await openRouterJson<T>(system, user);
      if (!options.parse) return result;

      try {
        return { ...result, data: options.parse(result.data) };
      } catch {
        throw new Error(candidate + " returned an invalid structured response.");
      }
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError ?? new Error("No AI provider is configured.");
}
