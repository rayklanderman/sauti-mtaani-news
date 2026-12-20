import { ImageResponse } from "next/og";

import { getRepository } from "@/lib/data";
import { truncate } from "@/lib/ai/editorial";

export const runtime = "nodejs";
export const revalidate = 3600;

/**
 * Branded 1200x630 social card for published articles without cleared
 * photography of their own. Drafts return 404 so this route can never leak
 * unpublished content to crawlers.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const article = await (await getRepository()).getPublishedArticleBySlug(slug);
  if (!article) return new Response("Not found", { status: 404 });
  const { headline } = article;
  const category = article.category.name;

  return new ImageResponse(
    (
      <div
        style={{
          width: "1200px",
          height: "630px",
          display: "flex",
          flexDirection: "column",
          background: "#0A2342",
          color: "white",
          fontFamily: "sans-serif",
          position: "relative",
        }}
      >
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            width: "100%",
            height: "100%",
            padding: "56px 64px",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
            <div
              style={{
                display: "flex",
                background: "#EA580C",
                color: "white",
                fontSize: "22px",
                fontWeight: 700,
                letterSpacing: "3px",
                padding: "10px 18px",
              }}
            >
              SAUTI MTAANI NEWS
            </div>
            <div style={{ fontSize: "20px", color: "#F5C9A8", letterSpacing: "2px", textTransform: "uppercase" }}>
              {category}
            </div>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
            <div style={{ fontSize: headline.length > 90 ? "44px" : "54px", fontWeight: 700, lineHeight: 1.15, maxWidth: "1020px" }}>
              {truncate(headline, 140)}
            </div>
            <div style={{ fontSize: "22px", color: "#D8DEE8" }}>news.sautimtaani.site</div>
          </div>
        </div>
      </div>
    ),
    { width: 1200, height: 630 },
  );
}
