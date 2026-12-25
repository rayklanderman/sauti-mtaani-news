import { Node, mergeAttributes } from "@tiptap/core";

const str = (value: unknown): string => (typeof value === "string" ? value : "");

/**
 * Custom block nodes mirror the shapes already handled by
 * components/editorial/article-content.tsx, so editor JSON renders unchanged
 * on the public site.
 */
export const Figure = Node.create({
  name: "figure",
  group: "block",
  atom: true,
  draggable: true,
  addAttributes() {
    return {
      src: { default: "" },
      srcSet: { default: "" },
      sizes: { default: "" },
      width: { default: null },
      height: { default: null },
      alt: { default: "" },
      caption: { default: "" },
      credit: { default: "" },
      creditUrl: { default: "" },
      mediaId: { default: "" },
      imageRef: { default: "" },
    };
  },
  parseHTML() {
    return [{ tag: "figure[data-figure]" }];
  },
  renderHTML({ HTMLAttributes }) {
    const a = HTMLAttributes as Record<string, unknown>;
    return [
      "figure",
      mergeAttributes(a, { "data-figure": "", class: "editor-figure" }),
      ["img", { src: str(a.src), alt: str(a.alt), draggable: "false" }],
      ["figcaption", {}, [str(a.caption), str(a.credit) ? ` — ${str(a.credit)}` : ""].join("")],
    ];
  },
});

export const Embed = Node.create({
  name: "embed",
  group: "block",
  atom: true,
  addAttributes() {
    return { provider: { default: "youtube" }, url: { default: "" }, title: { default: "" }, caption: { default: "" }, showOriginal: { default: false } };
  },
  parseHTML() {
    return [{ tag: "div[data-embed]" }];
  },
  renderHTML({ HTMLAttributes }) {
    const a = HTMLAttributes as Record<string, unknown>;
    return [
      "div",
      mergeAttributes(a, { "data-embed": "", class: "editor-embed" }),
      ["strong", {}, `${str(a.provider)}: `],
      ["span", {}, str(a.title) || str(a.url)],
    ];
  },
});

export const EvidenceCard = Node.create({
  name: "evidenceCard",
  group: "block",
  content: "paragraph+",
  defining: true,
  parseHTML() {
    return [{ tag: "aside[data-evidence-card]" }];
  },
  renderHTML() {
    return ["aside", { "data-evidence-card": "" }, 0];
  },
});

export const Stats = Node.create({
  name: "stats",
  group: "block",
  atom: true,
  addAttributes() {
    return { title: { default: "" }, items: { default: [] } };
  },
  parseHTML() {
    return [{ tag: "div[data-stats]" }];
  },
  renderHTML({ HTMLAttributes }) {
    const a = HTMLAttributes as Record<string, unknown>;
    const items = Array.isArray(a.items) ? (a.items as { value?: string; label?: string }[]) : [];
    return [
      "div",
      mergeAttributes(a, { "data-stats": "", class: "editor-stats" }),
      ["strong", {}, str(a.title) || "Statistics"],
      [
        "ul",
        {},
        ...items.map((item) => ["li", {}, `${str(item.value)} — ${str(item.label)}`]),
      ],
    ];
  },
});

export const Pullquote = Node.create({
  name: "pullquote",
  group: "block",
  content: "inline*",
  defining: true,
  addAttributes() {
    return { attribution: { default: "" }, role: { default: "" } };
  },
  parseHTML() {
    return [{ tag: "blockquote[data-pullquote]" }];
  },
  renderHTML({ HTMLAttributes }) {
    return ["blockquote", mergeAttributes(HTMLAttributes, { "data-pullquote": "", class: "editor-pullquote" }), 0];
  },
});
