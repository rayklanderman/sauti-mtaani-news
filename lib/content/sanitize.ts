import sanitizeHtml from "sanitize-html";

/**
 * Defence in depth for any stored HTML. Article bodies are rendered from
 * validated JSON, but excerpts and imported legacy markup pass through here.
 */
export const SANITIZE_OPTIONS: sanitizeHtml.IOptions = {
  allowedTags: [
    "p", "br", "strong", "b", "em", "i", "u", "s", "blockquote", "a", "ul", "ol", "li",
    "h2", "h3", "h4", "figure", "figcaption", "img", "table", "thead", "tbody", "tr",
    "th", "td", "hr", "span", "div", "sup", "sub", "code", "pre",
  ],
  allowedAttributes: {
    a: ["href", "title", "rel", "target"],
    img: ["src", "alt", "width", "height", "loading", "class"],
    span: ["class"],
    div: ["class"],
    figure: ["class"],
    th: ["scope", "colspan", "rowspan"],
    td: ["colspan", "rowspan"],
    "*": ["id"],
  },
  allowedSchemes: ["http", "https", "mailto", "tel"],
  allowedSchemesAppliedToAttributes: ["href", "src"],
  allowProtocolRelative: false,
  transformTags: {
    a: sanitizeHtml.simpleTransform("a", { rel: "noopener noreferrer" }),
    img: sanitizeHtml.simpleTransform("img", { loading: "lazy" }),
  },
  disallowedTagsMode: "discard",
  enforceHtmlBoundary: true,
};

export function sanitizeRichHtml(html: string): string {
  return sanitizeHtml(html, SANITIZE_OPTIONS);
}

export function stripHtml(html: string): string {
  return sanitizeHtml(html, { allowedTags: [], allowedAttributes: {} })
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

/** Normalise an optional user string: trim, collapse whitespace, cap length. */
export function cleanText(value: unknown, maxLength = 500): string | null {
  if (typeof value !== "string") return null;
  const cleaned = value.replace(/\u0000/g, "").replace(/[ \t]+/g, " ").replace(/\r\n?/g, "\n").trim();
  if (!cleaned) return null;
  return cleaned.slice(0, maxLength);
}

export function looksLikeMarkup(value: string): boolean {
  return /<\s*[a-z!/][^>]*>/i.test(value);
}
