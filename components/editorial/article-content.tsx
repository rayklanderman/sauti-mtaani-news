import type { ReactNode } from "react";
import { ExternalLink, Play } from "lucide-react";

import { visibleBodyNodes } from "@/lib/content/figure-dedup";
import { isExternalHref, safeHref, youtubeEmbedUrl, extractVimeoId } from "@/lib/content/links";
import type { RichTextDoc, RichTextNode, StatItem } from "@/lib/types";
import { cn } from "@/lib/utils";

/* -------------------------------------------------------------------------- */
/* Inline                                                                      */
/* -------------------------------------------------------------------------- */

function renderText(node: RichTextNode, key: string): ReactNode {
  let output: ReactNode = node.text ?? "";
  const marks = [...(node.marks ?? [])];

  // Links wrap the remaining marks so underline/bold styling is preserved.
  for (const mark of marks) {
    switch (mark.type) {
      case "bold":
        output = <strong key={`${key}-b`}>{output}</strong>;
        break;
      case "italic":
        output = <em key={`${key}-i`}>{output}</em>;
        break;
      case "underline":
        output = <u key={`${key}-u`}>{output}</u>;
        break;
      case "strike":
        output = <s key={`${key}-s`}>{output}</s>;
        break;
      case "code":
        output = (
          <code key={`${key}-c`} className="rounded bg-neutral-100 px-1 py-0.5 text-[0.9em]">
            {output}
          </code>
        );
        break;
      case "link": {
        const href = safeHref(mark.attrs?.href);
        if (!href) break;
        const external = isExternalHref(href);
        output = (
          <a
            key={`${key}-a`}
            href={href}
            {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
            className="underline decoration-orange/60 decoration-1 underline-offset-[3px] hover:decoration-orange hover:text-orange-ink"
          >
            {output}
          </a>
        );
        break;
      }
      default:
        break;
    }
  }
  return output;
}

function renderInline(nodes: RichTextNode[] | undefined): ReactNode {
  if (!nodes?.length) return null;
  return nodes.map((node, index) =>
    node.type === "text" ? renderText(node, String(index)) : <span key={index}>{renderInline(node.content)}</span>,
  );
}

/* -------------------------------------------------------------------------- */
/* Blocks                                                                      */
/* -------------------------------------------------------------------------- */

function renderFigure(node: RichTextNode): ReactNode {
  const attrs = node.attrs ?? {};
  const src = safeHref(attrs.src);
  if (!src) return null;
  const caption = typeof attrs.caption === "string" ? attrs.caption : "";
  const credit = typeof attrs.credit === "string" ? attrs.credit : "";
  const creditUrl = safeHref(attrs.creditUrl);
  const alt = typeof attrs.alt === "string" && attrs.alt.trim() ? attrs.alt : caption;
  const width = typeof attrs.width === "number" ? attrs.width : undefined;
  const height = typeof attrs.height === "number" ? attrs.height : undefined;
  const srcSet = typeof attrs.srcSet === "string" ? attrs.srcSet : undefined;
  const sizes = typeof attrs.sizes === "string" ? attrs.sizes : "(min-width: 1024px) 720px, 100vw";

  return (
    <figure className="my-8">
      <img
        src={src}
        srcSet={srcSet}
        sizes={sizes}
        alt={alt}
        width={width}
        height={height}
        loading="lazy"
        decoding="async"
        className="w-full bg-cream-dark"
      />
      {(caption || credit) && (
        <figcaption className="mt-2 border-l-2 border-orange/70 pl-3 font-sans text-[13px] leading-5 text-ink-muted">
          {caption && <span>{caption}</span>}
          {credit && (
            <span className="block text-[12px] text-ink-faint">
              Photo:{" "}
              {creditUrl ? (
                <a
                  href={creditUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline underline-offset-2 hover:text-orange-ink"
                >
                  {credit}
                </a>
              ) : (
                credit
              )}
            </span>
          )}
        </figcaption>
      )}
    </figure>
  );
}

function renderStats(node: RichTextNode): ReactNode {
  const attrs = node.attrs ?? {};
  const items = Array.isArray(attrs.items) ? (attrs.items as StatItem[]) : [];
  const title = typeof attrs.title === "string" ? attrs.title : null;
  const sanitized = items.filter((item) => item && typeof item.value === "string" && item.value.trim());
  if (!sanitized.length) return null;

  return (
    <aside className="my-8 border-y border-rule bg-cream/60 px-4 py-5 sm:px-6" aria-label={title ?? "Key figures"}>
      {title && (
        <p className="mb-3 font-sans text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-muted">{title}</p>
      )}
      <dl className="grid gap-x-6 gap-y-5 sm:grid-cols-2 lg:grid-cols-4">
        {sanitized.map((item, index) => (
          <div key={index} className="min-w-0">
            <dt className="sr-only">{item.label}</dt>
            <dd className="font-serif text-[26px] leading-none text-navy">{item.value}</dd>
            <p className="mt-1.5 text-[12.5px] leading-5 text-ink-muted">{item.label}</p>
            {item.note && <p className="mt-1 text-[11.5px] leading-4 text-ink-faint">{item.note}</p>}
          </div>
        ))}
      </dl>
    </aside>
  );
}

function renderEmbed(node: RichTextNode): ReactNode {
  const attrs = node.attrs ?? {};
  const url = safeHref(attrs.url);
  if (!url) return null;
  const title = typeof attrs.title === "string" ? attrs.title : "Embedded media";
  const caption = typeof attrs.caption === "string" ? attrs.caption : null;

  const youtubeUrl = youtubeEmbedUrl(url);
  const vimeoId = extractVimeoId(url);

  if (youtubeUrl) {
    return (
      <figure className="my-8">
        <div className="relative aspect-video w-full overflow-hidden bg-navy">
          <iframe
            src={youtubeUrl}
            title={title}
            loading="lazy"
            allow="accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            referrerPolicy="strict-origin-when-cross-origin"
            allowFullScreen
            className="absolute inset-0 h-full w-full border-0"
          />
        </div>
        {(caption || title) && (
          <figcaption className="mt-2 font-sans text-[13px] leading-5 text-ink-muted">
            {caption || title}
          </figcaption>
        )}
      </figure>
    );
  }

  if (vimeoId) {
    return (
      <figure className="my-8">
        <div className="relative aspect-video w-full overflow-hidden bg-navy">
          <iframe
            src={`https://player.vimeo.com/video/${vimeoId}`}
            title={title}
            loading="lazy"
            allow="autoplay; fullscreen; picture-in-picture"
            referrerPolicy="strict-origin-when-cross-origin"
            allowFullScreen
            className="absolute inset-0 h-full w-full border-0"
          />
        </div>
        {(caption || title) && (
          <figcaption className="mt-2 font-sans text-[13px] leading-5 text-ink-muted">
            {caption || title}
          </figcaption>
        )}
      </figure>
    );
  }

  const originalPost = attrs.showOriginal === true && attrs.provider === "x"
    ? url.match(/^https:\/\/(?:www\.)?x\.com\/[A-Za-z0-9_]+\/status\/(\d{10,22})(?:[/?#]|$)/)?.[1]
    : null;
  if (originalPost) {
    return (
      <figure className="my-7 max-w-[550px]">
        <iframe
          className="h-[420px] w-full border-0 sm:h-[380px]"
          src={"https://platform.twitter.com/embed/Tweet.html?id=" + originalPost + "&lang=en&theme=light&dnt=true"}
          title={title}
          loading="lazy"
          referrerPolicy="no-referrer"
          sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox"
        />
        <figcaption className="mt-1 font-sans text-[13px] leading-5 text-ink-muted">
          {caption && <>{caption} </>}
          <a href={url} rel="noopener noreferrer" target="_blank" className="underline underline-offset-2">Original post on X</a>
        </figcaption>
      </figure>
    );
  }

  // Other social posts use a source link.
  return (
    <figure className="my-8">
      <a
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        className="group flex items-start gap-4 border border-rule bg-white p-4 transition-colors hover:border-navy"
      >
        <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center bg-navy text-white">
          <Play className="size-4" aria-hidden="true" />
        </span>
        <span className="min-w-0">
          <span className="block font-sans text-sm font-semibold text-navy group-hover:text-orange-ink">{title}</span>
          <span className="mt-1 flex items-center gap-1 text-[12px] text-ink-muted">
            View the original post <ExternalLink className="size-3" aria-hidden="true" />
          </span>
        </span>
      </a>
      {caption && <figcaption className="mt-2 font-sans text-[13px] leading-5 text-ink-muted">{caption}</figcaption>}
    </figure>
  );
}

function renderTable(node: RichTextNode): ReactNode {
  const rows = node.content ?? [];
  if (!rows.length) return null;
  const first = rows[0];
  if (!first) return null;
  const rest = rows.slice(1);
  const hasHeader = Boolean(first?.content?.some((cell) => cell.type === "tableHeader"));

  const cells = (row: RichTextNode) =>
    (row.content ?? []).map((cell, index) => {
      const Tag = cell.type === "tableHeader" ? "th" : "td";
      return (
        <Tag
          key={index}
          scope={Tag === "th" ? "col" : undefined}
          className={cn(
            "border-b border-rule px-3 py-2 text-left align-top",
            Tag === "th" ? "bg-cream/70 font-sans text-[12px] font-semibold uppercase tracking-wide text-navy" : "",
          )}
        >
          {renderInline(cell.content)}
        </Tag>
      );
    });

  return (
    <div className="my-8 overflow-x-auto">
      <table className="w-full min-w-[480px] border-collapse text-[14px] leading-6">
        {hasHeader && <thead>{<tr>{cells(first)}</tr>}</thead>}
        <tbody>{(hasHeader ? rest : rows).map((row, index) => <tr key={index}>{cells(row)}</tr>)}</tbody>
      </table>
    </div>
  );
}

function renderPullquote(node: RichTextNode): ReactNode {
  const attrs = node.attrs ?? {};
  const attribution = typeof attrs.attribution === "string" ? attrs.attribution : "";
  const role = typeof attrs.role === "string" ? attrs.role : "";
  return (
    <blockquote className="my-9 border-y border-navy/15 py-6 sm:border-y-0 sm:border-l-4 sm:border-orange sm:pl-6">
      <p className="font-serif text-[22px] leading-[1.4] text-navy sm:text-[25px]">{renderInline(node.content)}</p>
      {(attribution || role) && (
        <footer className="mt-3 font-sans text-[13px] text-ink-muted">
          {attribution && <span className="font-semibold text-ink">— {attribution}</span>}
          {attribution && role ? ", " : null}
          {role}
        </footer>
      )}
    </blockquote>
  );
}

function renderNode(node: RichTextNode, index: number): ReactNode {
  switch (node.type) {
    case "paragraph": {
      const children = renderInline(node.content);
      if (!children) return null;
      return (
        <p key={index} className="mb-5 last:mb-0">
          {children}
        </p>
      );
    }
    case "heading": {
      const level = Number(node.attrs?.level ?? 2);
      const Tag = level === 3 ? "h3" : level === 4 ? "h4" : "h2";
      return (
        <Tag key={index} className={cn("scroll-mt-24", Tag === "h2" ? "mt-10 mb-4" : "mt-8 mb-3")}>
          {renderInline(node.content)}
        </Tag>
      );
    }
    case "evidenceCard":
      return (
        <aside key={index} data-evidence-card
          className="my-5 min-w-0 break-words border border-rule border-l-4 border-l-orange bg-cream px-4 py-4 font-sans text-[15px] leading-relaxed text-navy sm:px-5 [&_p]:mb-2 [&_p:last-child]:mb-0">
          {node.content?.map((child, childIndex) => renderNode(child, childIndex))}
        </aside>
      );
    case "blockquote":
      return (
        <blockquote
          key={index}
          className="my-7 border-l-2 border-navy/30 pl-5 font-serif text-[19px] leading-[1.65] text-ink-body"
        >
          {node.content?.map((child, childIndex) => renderNode(child, childIndex))}
        </blockquote>
      );
    case "bulletList":
      return (
        <ul key={index} className="my-5 list-disc space-y-2 pl-5 marker:text-orange">
          {node.content?.map((item, itemIndex) => (
            <li key={itemIndex} className="pl-1">
              {item.content?.map((child, childIndex) => renderNode(child, childIndex))}
            </li>
          ))}
        </ul>
      );
    case "orderedList":
      return (
        <ol key={index} className="my-5 list-decimal space-y-2 pl-5 marker:font-semibold marker:text-navy">
          {node.content?.map((item, itemIndex) => (
            <li key={itemIndex} className="pl-1">
              {item.content?.map((child, childIndex) => renderNode(child, childIndex))}
            </li>
          ))}
        </ol>
      );
    case "listItem":
      return <Fragment key={index}>{node.content?.map((child, childIndex) => renderNode(child, childIndex))}</Fragment>;
    case "horizontalRule":
      return <hr key={index} className="my-10 border-0 border-t border-rule" />;
    case "hardBreak":
      return <br key={index} />;
    case "figure":
      return <Figure key={index} node={node} />;
    case "stats":
      return <Stats key={index} node={node} />;
    case "embed":
      return <Embed key={index} node={node} />;
    case "pullquote":
      return <Pullquote key={index} node={node} />;
    case "table":
      return <Table key={index} node={node} />;
    case "codeBlock":
      return (
        <pre key={index} className="my-6 overflow-x-auto border border-rule bg-neutral-50 p-4 text-[13px]">
          <code>{node.content?.map((child) => child.text).join("")}</code>
        </pre>
      );
    default:
      return null;
  }
}

function Fragment({ children }: { children: ReactNode }) {
  return <>{children}</>;
}

function Figure({ node }: { node: RichTextNode }) {
  return <>{renderFigure(node)}</>;
}
function Stats({ node }: { node: RichTextNode }) {
  return <>{renderStats(node)}</>;
}
function Embed({ node }: { node: RichTextNode }) {
  return <>{renderEmbed(node)}</>;
}
function Pullquote({ node }: { node: RichTextNode }) {
  return <>{renderPullquote(node)}</>;
}
function Table({ node }: { node: RichTextNode }) {
  return <>{renderTable(node)}</>;
}

export function ArticleContent({
  doc,
  className,
  featuredMediaId,
}: {
  doc: RichTextDoc;
  className?: string;
  featuredMediaId?: string | null;
}) {
  const content = Array.isArray(doc?.content) ? doc.content : [];
  if (!content.length) return null;

  // The featured photograph is rendered once above the body (with its caption
  // and credit); visibleBodyNodes suppresses its duplicate opening figure.
  const visible = visibleBodyNodes(content, featuredMediaId);

  return (
    <div className={cn("article-body", className)}>{visible.map((node, index) => renderNode(node, index))}</div>
  );
}
