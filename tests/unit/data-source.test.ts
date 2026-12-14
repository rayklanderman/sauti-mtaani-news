import { afterEach, describe, expect, it } from "vitest";

import { resolveDataSource } from "@/lib/env.server";

const original = { ...process.env };

function setEnv(patch: Record<string, string | undefined>) {
  for (const key of [
    "NODE_ENV",
    "NEXT_PHASE",
    "NEXT_PUBLIC_SUPABASE_URL",
    "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
    "NEXT_PUBLIC_SUPABASE_ANON_KEY",
    "SUPABASE_URL",
    "SUPABASE_ANON_KEY",
    "NEWS_DATA_SOURCE",
    "NEWS_ALLOW_FILESYSTEM_IN_PRODUCTION",
  ]) {
    delete process.env[key];
  }
  Object.assign(process.env, patch);
}

afterEach(() => {
  process.env = { ...original };
});

describe("production data source safety", () => {
  it("fails closed in production without [PERSON_NAME] configuration", () => {
    setEnv({ NODE_ENV: "production" });
    expect(() => resolveDataSource()).toThrow(/not configured/i);
  });

  it("fails closed when filesystem mode is forced in production", () => {
    setEnv({ NODE_ENV: "production", NEWS_DATA_SOURCE: "filesystem" });
    expect(() => resolveDataSource()).toThrow(/disabled in production/i);
  });

  it("permits filesystem mode in development", () => {
    setEnv({ NODE_ENV: "development" });
    expect(resolveDataSource()).toBe("filesystem");
  });

  it("uses [PERSON_NAME] when a publishable key is present", () => {
    setEnv({
      NODE_ENV: "production",
      NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co",
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test",
    });
    expect(resolveDataSource()).toBe("supabase");
  });
});
