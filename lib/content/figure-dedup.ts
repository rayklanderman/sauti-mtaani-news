import type { RichTextNode } from "@/lib/types";

const MEDIA_ID_PATTERN = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;

/** Identity of a figure's underlying media asset, regardless of derivative or URL form. */
export function figureMediaKey(node: RichTextNode): string | null {
  const attrs = node.attrs ?? {};
  if (typeof attrs.mediaId === "string" && attrs.mediaId) return attrs.mediaId.toLowerCase();
  const src = typeof attrs.src === "string" ? attrs.src : "";
  const match = src.match(MEDIA_ID_PATTERN);
  return match ? match[0].toLowerCase() : null;
}

/**
 * Body nodes to render when the featured photograph is already shown above
 * the article: suppress the featured asset when it also opens the body, and
 * suppress consecutive repeats of the same asset. Genuinely different
 * photographs — and later intentional reuse — are preserved.
 */
export function visibleBodyNodes(content: RichTextNode[], featuredMediaId?: string | null): RichTextNode[] {
  const featuredKey = featuredMediaId?.toLowerCase() ?? null;
  let seenFirstFigure = false;
  let previousFigureKey: string | null = null;
  const visible: RichTextNode[] = [];

  for (const node of content) {
    if (node.type === "figure") {
      const key = figureMediaKey(node);
      const isFirstFigure = !seenFirstFigure;
      seenFirstFigure = true;
      if (key && ((isFirstFigure && key === featuredKey) || key === previousFigureKey)) continue;
      previousFigureKey = key;
    } else {
      previousFigureKey = null;
    }
    visible.push(node);
  }
  return visible;
}
