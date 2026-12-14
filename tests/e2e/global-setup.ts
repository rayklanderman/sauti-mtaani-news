import fs from "node:fs";
import path from "node:path";

const E2E_ROOT = path.join(process.cwd(), ".data", "e2e");

/**
 * Playwright runs against its own throwaway filesystem store, so seeding and
 * publishing in tests never touches the real .data directory.
 */
export default function globalSetup() {
  fs.rmSync(E2E_ROOT, { recursive: true, force: true });
}
