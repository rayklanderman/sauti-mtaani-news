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
    return clean(process.env.NEWS_DEV_ADMIN_EMAIL) ?? "[EMAIL]";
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
 * The repository is chosen at request time, never at build time, so that a
 * production build can succeed without secrets while a misconfigured
 * deployment still refuses to pretend it is a real newsroom.
 */
export function resolveDataSource(): "supabase" | "filesystem" {
  const override = serverEnv.dataSourceOverride;
  if (override === "filesystem" || override === "supabase") return override;
  return supabaseConfigured() ? "supabase" : "filesystem";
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
