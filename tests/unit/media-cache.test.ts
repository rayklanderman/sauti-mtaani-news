import { describe, expect, it } from "vitest";

import { mediaCacheControl } from "@/lib/media/cache";

describe("media cache policy", () => {
  it("caches only published derivatives", () => {
    expect(mediaCacheControl(true, false)).toContain("public");
    expect(mediaCacheControl(true, false)).toContain("immutable");
  });

  it("never caches originals, even when the asset is public", () => {
    expect(mediaCacheControl(true, true)).toBe("private, no-store, max-age=0");
  });

  it("never caches drafts", () => {
    expect(mediaCacheControl(false, false)).toBe("private, no-store, max-age=0");
    expect(mediaCacheControl(false, true)).toBe("private, no-store, max-age=0");
  });
});
