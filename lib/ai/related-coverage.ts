import type { Article, RichTextNode } from "@/lib/types";

const earlierCoverageLabel = "Earlier coverage. ";

export function isEarlierCoverageParagraph(node: RichTextNode): boolean {
  return node.type === "paragraph" && node.content?.[0]?.text === earlierCoverageLabel;
}

export function earlierCoverageParagraph(article: Article): RichTextNode {
  return {
    type: "paragraph",
    content: [
      { type: "text", text: earlierCoverageLabel },
      { type: "text", text: article.headline, marks: [{ type: "link", attrs: { href: "/news/" + article.slug } }] },
    ],
  };
}

export function coveragePhotoIds(article: Article): string[] {
  return [...new Set([
    article.featuredMediaId,
    ...(article.contentJson.content ?? []).flatMap((node) => (
      node.type === "figure" && typeof node.attrs?.mediaId === "string" ? [node.attrs.mediaId] : []
    )),
  ].filter((id): id is string => Boolean(id)))];
}
