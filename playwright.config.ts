import { defineConfig, devices } from "@playwright/test";

const port = 3101;

const e2eEnv: Record<string, string> = {
  NEWS_DATA_SOURCE: "filesystem",
  NEWS_DATA_DIR: ".data/e2e/db",
  NEWS_MEDIA_DIR: ".data/e2e/media",
  NEWS_DEV_ADMIN_EMAIL: "dev-admin@sauti.local",
  NEWS_DEV_ADMIN_PASSWORD: "sauti-news-e2e-admin",
  NEWS_SESSION_SECRET: "e2e-only-session-secret-0123456789abcdef",
  NEWS_IP_HASH_SALT: "e2e-only-ip-salt",
  NEXT_PUBLIC_SITE_URL: `http://localhost:${port}`,
};

Object.assign(process.env, e2eEnv);

export default defineConfig({
  testDir: "./tests/e2e",
  globalSetup: "./tests/e2e/global-setup.ts",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 120_000,
  reporter: [["list"]],
  use: {
    baseURL: `http://localhost:${port}`,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    {
      name: "chromium",
      // Set PLAYWRIGHT_CHANNEL=chrome to use an installed browser instead of
      // downloading the bundled Chromium.
      use: { ...devices["Desktop Chrome"], channel: process.env.PLAYWRIGHT_CHANNEL || undefined },
    },
  ],
  webServer: {
    command: `npx next dev -p ${port}`,
    url: `http://localhost:${port}`,
    reuseExistingServer: false,
    timeout: 180_000,
    env: e2eEnv,
  },
});


