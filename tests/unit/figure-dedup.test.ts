import { describe, expect, it } from "vitest";

import { figureMediaKey, visibleBodyNodes } from "@/lib/content/figure-dedup";
import type { RichTextNode } from "@/lib/types";

const A = "aaaaaaaa-1111-4111-8111-111111111111";
const B = "bbbbbbbb-2222-4222-8222-222222222222";

const figure = (attrs: Record<string, unknown>): RichTextNode => ({ type: "figure", attrs });
const para = (text: string): RichTextNode => ({ type: "paragraph", content: [{ type: "text", text }] });

describe("figureMediaKey", () => {
  it("prefers mediaId and falls back to the UUID in normalized paths", () => {
    expect(figureMediaKey(figure({ mediaId: A }))).toBe(A);
    expect(figureMediaKey(figure({ src: `/media/${A}/hero.webp` }))).toBe(A);
    expect(figureMediaKey(figure({ src: `https://x.co/storage/v1/object/public/news-media-public/${A}/og.jpg` }))).toBe(A);
    expect(figureMediaKey(figure({ src: "/media/original.jpg" }))).toBeNull();
  });
});

describe("visibleBodyNodes", () => {
  it("suppresses the opening figure when it duplicates the featured media", () => {
    const nodes = [figure({ mediaId: A, src: `/media/${A}/hero.webp` }), para("body")];
    expect(visibleBodyNodes(nodes, A)).toEqual([para("body")]);
  });

  it("matches featured media across derivative references", () => {
    const nodes = [figure({ src: `/media/${A}/medium.webp` }), para("body")];
    expect(visibleBodyNodes(nodes, A)).toEqual([para("body")]);
  });

  it("keeps a different opening photograph", () => {
    const nodes = [figure({ mediaId: B }), para("body")];
    expect(visibleBodyNodes(nodes, A)).toHaveLength(2);
  });

  it("suppresses consecutive repeats but preserves later intentional reuse", () => {
    const nodes = [
      figure({ mediaId: B }),
      figure({ mediaId: B }),
      para("between"),
      figure({ mediaId: B }),
    ];
    const visible = visibleBodyNodes(nodes, A);
    expect(visible.filter((n) => n.type === "figure")).toHaveLength(2);
  });

  it("keeps everything when there is no featured media", () => {
    const nodes = [figure({ mediaId: A }), para("body")];
    expect(visibleBodyNodes(nodes, null)).toHaveLength(2);
    expect(visibleBodyNodes(nodes)).toHaveLength(2);
  });
});
