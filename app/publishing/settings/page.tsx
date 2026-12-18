import Link from "next/link";

import { aiConfigStatus } from "@/lib/ai/config";
import { todayTokens } from "@/lib/ai/store";

export default async function StudioSettingsPage() {
  const status = aiConfigStatus();
  const tokens = await todayTokens().catch(() => 0);
  const rows: [string, string][] = [
    ["AI research enabled", status.enabled ? "Yes" : "No"],
    ["AI provider", status.provider],
    ["Reasoning model", status.model],
    ["OpenRouter model", status.openrouterModel],
    ["OpenRouter free-only", status.openrouterFreeOnly ? "Yes" : "No"],
    ["Web research provider", status.searchProvider],
    ["Groq API key configured", status.hasGroqKey ? "Yes" : "No"],
    ["OpenRouter API key configured", status.hasOpenRouterKey ? "Yes" : "No"],
    ["Firecrawl API key configured", status.hasFirecrawlKey ? "Yes" : "No"],
    ["Max searches per research job", String(status.limits.maxSearchesPerJob)],
    ["Max sources per job", String(status.limits.maxSourcesPerJob)],
    ["Max image searches per job", String(status.limits.maxImagesPerJob)],
    ["Daily token limit", status.limits.dailyTokenLimit.toLocaleString()],
    ["Tokens recorded today", tokens.toLocaleString()],
    ["Concurrent research jobs", String(status.limits.maxConcurrentJobs)],
  ];

  return (
    <div className="max-w-2xl space-y-5">
      <div>
        <h1 className="font-serif text-[26px] font-semibold text-navy">Settings</h1>
        <p className="mt-1 text-[13px] leading-5 text-ink-muted">
          Provider credentials live only in server environment variables and are never shown here. Limits are
          enforced on the server before any provider call is made.
        </p>
      </div>
      {!status.ready && (
        <p role="status" className="border border-rule bg-cream px-4 py-3 text-[13px] leading-5 text-ink-muted">
          Not ready: {status.problems.join(" ")}
        </p>
      )}
      <section className="border border-rule bg-white">
        <dl className="divide-y divide-rule">
          {rows.map(([label, value]) => (
            <div key={label} className="flex items-center justify-between px-4 py-2.5 text-[13px]">
              <dt className="text-ink-muted">{label}</dt>
              <dd className="font-semibold text-navy">{value}</dd>
            </div>
          ))}
        </dl>
      </section>
      <p className="text-[13px] text-ink-muted">
        Editorial roles and site settings remain in the{" "}
        <Link href="/admin/settings" className="font-semibold text-orange-ink underline underline-offset-2">newsroom settings</Link>.
        {" "}Usage is also recorded in the research audit trail.
      </p>
    </div>
  );
}
