function clean(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}

export const serverEnv = {
  get supabaseUrl() {
    return clean(process.env.SUPABASE_URL) ?? clean(process.env.NEXT_PUBLIC_SUPABASE_URL);
  },
  get supabaseAnonKey() {
    return (
      clean(process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY) ??
      clean(process.env.SUPABASE_ANON_KEY) ??
      clean(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)
    );
  },
  get supabaseServiceRoleKey() {
    return clean(process.env.SUPABASE_SERVICE_ROLE_KEY);
  },
  get cronSecret() {
    return clean(process.env.CRON_SECRET);
  },
  get devAdminEmail() {
    return clean(process.env.NEWS_DEV_ADMIN_EMAIL) ?? "dev-admin@sauti.local";
  },
  get devAdminPassword() {
    return clean(process.env.NEWS_DEV_ADMIN_PASSWORD);
  },
  get devEditorPassword() {
    return clean(process.env.NEWS_DEV_EDITOR_PASSWORD);
  },
  get devContributorPassword() {
    return clean(process.env.NEWS_DEV_CONTRIBUTOR_PASSWORD);
  },
  get sessionSecret() {
    return clean(process.env.NEWS_SESSION_SECRET);
  },
  get dataSourceOverride() {
    return clean(process.env.NEWS_DATA_SOURCE);
  },
  get mediaDir() {
    return clean(process.env.NEWS_MEDIA_DIR) ?? ".data/media";
  },
  get dataDir() {
    return clean(process.env.NEWS_DATA_DIR) ?? ".data/db";
  },
  get ipHashSalt() {
    return clean(process.env.NEWS_IP_HASH_SALT) ?? "dev-only-ip-salt";
  },
};

export function supabaseConfigured(): boolean {
  return Boolean(serverEnv.supabaseUrl && serverEnv.supabaseAnonKey);
}

export function supabaseAdminConfigured(): boolean {
  return Boolean(serverEnv.supabaseUrl && serverEnv.supabaseServiceRoleKey);
}

/**
 * The repository is chosen at request time. In production a missing
 * configuration is a hard failure rather than a silent filesystem fallback:
 * a public news site must never serve stale build artefacts or local files as
 * if they were live editorial data.
 */
export function resolveDataSource(): "supabase" | "filesystem" {
  const override = serverEnv.dataSourceOverride;
  const isProduction = process.env.NODE_ENV === "production";
  const isBuild = process.env.NEXT_PHASE === "phase-production-build";

  if (override === "filesystem") {
    if (isProduction && !isBuild && process.env.NEWS_ALLOW_FILESYSTEM_IN_PRODUCTION !== "true") {
      throw new Error(
        "Filesystem data mode is disabled in production. Configure Supabase, or set NEWS_ALLOW_FILESYSTEM_IN_PRODUCTION=true only for a controlled preview.",
      );
    }
    return "filesystem";
  }

  if (override === "supabase") {
    if (!supabaseConfigured()) {
      throw new Error("NEWS_DATA_SOURCE=supabase requires NEXT_PUBLIC_SUPABASE_URL and a publishable key.");
    }
    return "supabase";
  }

  if (!supabaseConfigured()) {
    if (isProduction && !isBuild) {
      throw new Error(
        "News data source is not configured. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY.",
      );
    }
    return "filesystem";
  }

  return "supabase";
}

export function assertProductionConfiguration(): string[] {
  const problems: string[] = [];
  if (process.env.NODE_ENV !== "production") return problems;

  if (!supabaseConfigured()) {
    problems.push(
      "SUPABASE_URL and SUPABASE_ANON_KEY are not set; the site is running from the local filesystem fallback.",
    );
  }
  if (!serverEnv.supabaseServiceRoleKey) {
    problems.push("SUPABASE_SERVICE_ROLE_KEY is not set; uploads, newsletter mail and auditing are disabled.");
  }
  if (!serverEnv.sessionSecret || serverEnv.sessionSecret.length < 32) {
    problems.push("NEWS_SESSION_SECRET must be at least 32 characters in production.");
  }
  if (!process.env.NEXT_PUBLIC_SITE_URL) {
    problems.push("NEXT_PUBLIC_SITE_URL is not set; canonical URLs and feeds will be wrong.");
  }
  return problems;
}

