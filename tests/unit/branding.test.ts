import fs from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { SITE } from "@/lib/site";

const ROOT = process.cwd();
const SCAN_DIRS = ["app", "components", "content", "lib"];
const TOKENS = ["[PERSON_NAME]", "[ADDRESS]", "[EMAIL]", "[PHONE]", "[REDACTED]"];

function walk(dir: string, files: string[] = []): string[] {
  for (const entry of fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true })) {
    const rel = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(rel, files);
    else if (/\.(ts|tsx)$/.test(entry.name)) files.push(rel);
  }
  return files;
}

describe("public identity", () => {
  it("keeps a single verified identity in lib/site.ts", () => {
    expect(SITE.name).toBe("Sauti Mtaani News");
    expect(SITE.civic.name).toBe("Sauti Mtaani");
    expect(SITE.publisher.city).toBe("Nairobi");
    expect(SITE.publisher.country).toBe("Kenya");
    expect(SITE.description).toContain("Sauti Mtaani News");
    expect(SITE.description.toLowerCase()).not.toContain("independent");
  });

  it("does not invent contact addresses", () => {
    for (const value of [SITE.contactEmail, SITE.editorialEmail]) {
      expect(value === "" || /@/.test(value)).toBe(true);
    }
  });

  it("has no template placeholders in source", () => {
    const offenders: string[] = [];
    for (const dir of SCAN_DIRS) {
      for (const file of walk(dir)) {
        const source = fs.readFileSync(path.join(ROOT, file), "utf8");
        for (const token of TOKENS) {
          if (source.includes(token)) offenders.push(`${file} -> ${token}`);
        }
      }
    }
    expect(offenders).toEqual([]);
  });

  it("ships the authentic mark and every referenced icon", () => {
    for (const file of [
      "public/brand/logo-mark.svg",
      "public/brand/favicon.svg",
      "public/brand/apple-touch-icon.png",
      "public/brand/og-default.jpg",
      "public/manifest.webmanifest",
    ]) {
      expect(fs.existsSync(path.join(ROOT, file)), file).toBe(true);
    }

    const mark = fs.readFileSync(path.join(ROOT, "public/brand/logo-mark.svg"), "utf8");
    expect(mark).toContain("M20 13v22"); // sound-wave bars, not an RSS arc
    expect(mark).not.toContain("a16 16 0 0 1 16 16"); // rejected substitute mark
  });
});
