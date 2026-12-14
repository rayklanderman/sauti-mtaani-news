import { describe, expect, it } from "vitest";

import { assertPromotable, PromotionError } from "@/lib/media/promotion-policy";
import type { MediaAsset } from "@/lib/types";

function asset(overrides: Partial<MediaAsset> = {}): MediaAsset {
  return {
    id: "50000000-0000-4000-8000-000000000001",
    storagePath: "50000000-0000-4000-8000-000000000001/original.jpg",
    mimeType: "image/jpeg",
    width: 1600,
    height: 900,
    bytes: 1000,
    altText: "Test image",
    caption: null,
    credit: null,
    creditUrl: null,
    sourceUrl: null,
    rights: "owned",
    rightsNote: null,
    eventDate: null,
    variants: {
      hero: { path: "50000000-0000-4000-8000-000000000001/hero.webp", width: 1600, height: 900, mimeType: "image/webp", bytes: 900 },
      og: { path: "50000000-0000-4000-8000-000000000001/og.jpg", width: 1200, height: 630, mimeType: "image/jpeg", bytes: 800 },
    },
    isPublic: false,
    publishedAt: null,
    uploadedBy: null,
    createdAt: "2026-12-14T00:00:00.000Z",
    updatedAt: "2026-12-14T00:00:00.000Z",
    ...overrides,
  };
}

describe("media promotion trust boundary", () => {
  it("accepts a valid owned asset", () => {
    expect(() => assertPromotable(asset())).not.toThrow();
  });

  it("refuses an uncleared third-party asset", () => {
    expect(() => assertPromotable(asset({ rights: "third-party" }))).toThrow(PromotionError);
  });

  it("refuses a cross-asset derivative path", () => {
    const media = asset();
    media.variants.hero = {
      path: "99999999-0000-4000-8000-000000000009/hero.webp",
      width: 100,
      height: 100,
      mimeType: "image/webp",
      bytes: 1,
    };
    expect(() => assertPromotable(media)).toThrow(/does not belong/);
  });

  it("refuses an unknown derivative key", () => {
    const media = asset();
    (media.variants as Record<string, unknown>).banner = {
      path: "50000000-0000-4000-8000-000000000001/hero.webp",
      width: 100,
      height: 100,
      mimeType: "image/webp",
      bytes: 1,
    };
    expect(() => assertPromotable(media)).toThrow(/Unknown derivative/);
  });

  it("refuses an original disguised as a derivative", () => {
    const media = asset();
    media.variants.hero = {
      path: "50000000-0000-4000-8000-000000000001/original.jpg",
      width: 100,
      height: 100,
      mimeType: "image/jpeg",
      bytes: 1,
    };
    expect(() => assertPromotable(media)).toThrow();
  });

  it("refuses a storage identity that is not this asset's original", () => {
    expect(() => assertPromotable(asset({ storagePath: "someone-else/original.jpg" }))).toThrow(/storage identity/);
  });
});
