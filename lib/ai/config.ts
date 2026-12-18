function clean(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}
function intInRange(value: string | undefined, fallback: number, min: number, max: number): number {
  const parsed = Number.parseInt(value ?? "", 10);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(max, Math.max(min, parsed));
}
export type AiProvider = "auto" | "groq" | "openrouter";
const AI_PROVIDERS: AiProvider[] = ["auto", "groq", "openrouter"];
export interface AiConfig {
  enabled: boolean; provider: AiProvider; model: string;
  groqApiKey?: string; openrouterApiKey?: string; openrouterModel: string;
  openrouterFreeOnly: boolean; firecrawlApiKey?: string; searchProvider: string;
  maxSearchesPerJob: number; maxSourcesPerJob: number; maxImagesPerJob: number;
  dailyTokenLimit: number; maxConcurrentJobs: number;
}
export function aiConfig(): AiConfig {
  const rawProvider = clean(process.env.NEWS_AI_PROVIDER) ?? "auto";
  const provider: AiProvider = AI_PROVIDERS.includes(rawProvider as AiProvider) ? (rawProvider as AiProvider) : "auto";
  return {
    enabled: clean(process.env.NEWS_AI_ENABLED) === "true",
    provider,
    model: clean(process.env.NEWS_AI_MODEL) ?? "openai/gpt-oss-120b",
    groqApiKey: clean(process.env.GROQ_API_KEY),
    openrouterApiKey: clean(process.env.OPENROUTER_API_KEY),
    openrouterModel: clean(process.env.OPENROUTER_MODEL) ?? "openrouter/free",
    openrouterFreeOnly: clean(process.env.OPENROUTER_FREE_ONLY)?.toLowerCase() !== "false",
    firecrawlApiKey: clean(process.env.FIRECRAWL_API_KEY),
    searchProvider: clean(process.env.NEWS_AI_SEARCH_PROVIDER) ?? "firecrawl",
    maxSearchesPerJob: intInRange(process.env.NEWS_AI_MAX_SEARCHES_PER_JOB, 15, 1, 50),
    maxSourcesPerJob: intInRange(process.env.NEWS_AI_MAX_SOURCES_PER_JOB, 25, 1, 100),
    maxImagesPerJob: intInRange(process.env.NEWS_AI_MAX_IMAGES_PER_JOB, 15, 0, 30),
    dailyTokenLimit: intInRange(process.env.NEWS_AI_DAILY_TOKEN_LIMIT, 500000, 10000, 5000000),
    maxConcurrentJobs: intInRange(process.env.NEWS_AI_MAX_CONCURRENT_JOBS, 2, 1, 10),
  };
}
export function aiConfigStatus() {
  const config = aiConfig();
  const problems: string[] = [];
  if (!config.enabled) problems.push("NEWS_AI_ENABLED is not true, so research is disabled.");
  if (config.searchProvider !== "firecrawl") problems.push("Unsupported search provider: " + config.searchProvider + ".");
  if (!config.firecrawlApiKey) problems.push("FIRECRAWL_API_KEY is missing.");
  const groqReady = Boolean(config.groqApiKey);
  const openrouterReady = Boolean(config.openrouterApiKey);
  if (!groqReady && !openrouterReady) problems.push("No AI provider key is configured (GROQ_API_KEY or OPENROUTER_API_KEY).");
  if (config.provider === "groq" && !groqReady) problems.push("GROQ_API_KEY is missing for the Groq provider.");
  if (config.provider === "openrouter" && !openrouterReady) problems.push("OPENROUTER_API_KEY is missing for the OpenRouter provider.");
  return {
    enabled: config.enabled, ready: problems.length === 0, problems,
    provider: config.provider, model: config.model,
    openrouterModel: config.openrouterModel, openrouterFreeOnly: config.openrouterFreeOnly,
    searchProvider: config.searchProvider,
    hasGroqKey: groqReady, hasOpenRouterKey: openrouterReady, hasFirecrawlKey: Boolean(config.firecrawlApiKey),
    providerReady: { groq: groqReady, openrouter: openrouterReady },
    limits: { maxSearchesPerJob: config.maxSearchesPerJob, maxSourcesPerJob: config.maxSourcesPerJob, maxImagesPerJob: config.maxImagesPerJob, dailyTokenLimit: config.dailyTokenLimit, maxConcurrentJobs: config.maxConcurrentJobs },
  };
}
export function requireAiReady(): AiConfig {
  const config = aiConfig();
  const status = aiConfigStatus();
  if (!status.ready) throw new Error("AI research is not configured: " + status.problems.join(" "));
  return config;
}
