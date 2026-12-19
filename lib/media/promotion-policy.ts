import type { MediaAsset, MediaRights } from "@/lib/types";

const DERIVATIVES: Record<string, string> = {
  hero: "hero.webp",
  medium: "medium.webp",
  thumb: "thumb.webp",
  og: "og.jpg",
  avif: "hero.avif",
};

const PUBLISHABLE_RIGHTS: MediaRights[] = ["owned", "licensed", "cc-by", "public-domain"];

export class PromotionError extends Error {}

export interface PromotableMedia {
  id: string;
  storagePath: string;
  rights: MediaRights;
  variants: MediaAsset["variants"];
}

/**
 * Trust boundary for public promotion. Nothing from the database is trusted:
 * paths must belong to this asset, keys must be known derivatives, originals
 * can never be disguised, and rights must have been cleared.
 */
export function assertPromotable(asset: PromotableMedia, scopedEditorialUse = false): void {
  if (!PUBLISHABLE_RIGHTS.includes(asset.rights) && !(asset.rights === "fair-dealing" && scopedEditorialUse)) {
    throw new PromotionError(`Media is not cleared for publication (rights: ${asset.rights}).`);
  }

  if (!asset.storagePath.startsWith(`${asset.id}/original.`)) {
    throw new PromotionError("Media has an invalid private storage identity.");
  }

  for (const [key, variant] of Object.entries(asset.variants)) {
    if (!variant) continue;
    const expected = DERIVATIVES[key];
    if (!expected) {
      throw new PromotionError(`Unknown derivative key: ${key}`);
    }
    if (variant.path !== `${asset.id}/${expected}`) {
      throw new PromotionError(`Derivative ${key} does not belong to this media asset.`);
    }
    if (variant.path.includes("/original.")) {
      throw new PromotionError("Originals cannot be promoted as derivatives.");
    }
  }
}

export { DERIVATIVES };
