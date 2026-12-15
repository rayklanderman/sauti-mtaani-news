function clean(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}

function intInRange(value: string | undefined, fallback: number, min: number, max: number): number {
  const parsed = Number.parseInt(value ?? "", 10);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(max, Math.max(min, parsed));
}

export interface AiConfig {
  enabled: boolean;
  groqApiKey?: string;
  model: string;
  firecrawlApiKey?: string;
  searchProvider: string;
  maxSearchesPerJob: number;
  maxSourcesPerJob: number;
  maxImagesPerJob: number;
  dailyTokenLimit: number;
  maxConcurrentJobs: number;
}

export function aiConfig(): AiConfig {
  return {
    enabled: clean(process.env.NEWS_AI_ENABLED) === "true",
    groqApiKey: clean(process.env.GROQ_API_KEY),
    model: clean(process.env.NEWS_AI_MODEL) ?? "openai/gpt-oss-120b",
    firecrawlApiKey: clean(process.env.FIRECRAWL_API_KEY),
    searchProvider: clean(process.env.NEWS_AI_SEARCH_PROVIDER) ?? "firecrawl",
    maxSearchesPerJob: intInRange(process.env.NEWS_AI_MAX_SEARCHES_PER_JOB, 4, 1, 10),
    maxSourcesPerJob: intInRange(process.env.NEWS_AI_MAX_SOURCES_PER_JOB, 8, 1, 20),
    maxImagesPerJob: intInRange(process.env.NEWS_AI_MAX_IMAGES_PER_JOB, 6, 0, 12),
    dailyTokenLimit: intInRange(process.env.NEWS_AI_DAILY_TOKEN_LIMIT, 200_000, 10_000, 5_000_000),
    maxConcurrentJobs: intInRange(process.env.NEWS_AI_MAX_CONCURRENT_JOBS, 1, 1, 5),
  };
}

/** Boolean-only status for the Settings UI. Never returns key material. */
export function aiConfigStatus() {
  const config = aiConfig();
  const problems: string[] = [];
  if (!config.enabled) problems.push("NEWS_AI_ENABLED is not true, so research is disabled.");
  if (config.searchProvider !== "firecrawl") problems.push(`Unsupported search provider: ${config.searchProvider}.`);
  if (!config.firecrawlApiKey) problems.push("FIRECRAWL_API_KEY is missing.");
  if (!config.groqApiKey) problems.push("GROQ_API_KEY is missing.");
  return {
    enabled: config.enabled,
    ready: problems.length === 0,
    problems,
    model: config.model,
    searchProvider: config.searchProvider,
    hasGroqKey: Boolean(config.groqApiKey),
    hasFirecrawlKey: Boolean(config.firecrawlApiKey),
    limits: {
      maxSearchesPerJob: config.maxSearchesPerJob,
      maxSourcesPerJob: config.maxSourcesPerJob,
      maxImagesPerJob: config.maxImagesPerJob,
      dailyTokenLimit: config.dailyTokenLimit,
      maxConcurrentJobs: config.maxConcurrentJobs,
    },
  };
}

export function requireAiReady(): AiConfig {
  const config = aiConfig();
  const status = aiConfigStatus();
  if (!status.ready) throw new Error(`AI research is not configured: ${status.problems.join(" ")}`);
  return config;
}
