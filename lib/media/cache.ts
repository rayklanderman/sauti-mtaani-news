/**
 * Single decision point for media cache headers.
 * Originals, drafts and any protected asset must never be publicly cacheable.
 */
export function mediaCacheControl(isPublic: boolean, isOriginal: boolean): string {
  return isPublic && !isOriginal
    ? "public, max-age=31536000, immutable"
    : "private, no-store, max-age=0";
}
