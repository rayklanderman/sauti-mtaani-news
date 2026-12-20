"use client";

import { nairobiWallTime } from "@/lib/schedule";

import Link from "next/link";
import { useActionState, useState } from "react";

import { saveArticleAction, type ArticleActionState } from "@/app/actions/articles";
import { MediaPicker } from "@/components/admin/media-picker";
import { RichTextEditor } from "@/components/admin/rich-text-editor";
import { mediaUrl } from "@/lib/content/media-url";
import type { Article, Author, Category, EditorRole, MediaAsset, Tag } from "@/lib/types";

const INITIAL: ArticleActionState = { errors: {}, message: null };

const slugify = (value: string) =>
  value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 120);

function Field({
  label,
  error,
  hint,
  children,
}: {
  label: string;
  error?: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className="text-[11px] font-bold uppercase tracking-[0.1em] text-ink-muted">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-[11px] text-ink-faint">{hint}</span>}
      {error && <span className="mt-1 block text-[11px] font-semibold text-red-700">{error}</span>}
    </label>
  );
}

function MediaSlot({
  label,
  asset,
  onPick,
  onClear,
}: {
  label: string;
  asset: MediaAsset | null;
  onPick: () => void;
  onClear: () => void;
}) {
  const src = asset ? mediaUrl(asset, "thumb") : null;
  return (
    <div>
      <span className="text-[11px] font-bold uppercase tracking-[0.1em] text-ink-muted">{label}</span>
      <div className="mt-1 flex items-center gap-2 border border-rule bg-cream p-2">
        {src ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={src} alt={asset?.altText ?? ""} className="h-12 w-16 object-cover" />
        ) : (
          <span className="flex h-12 w-16 items-center justify-center text-[10px] text-ink-faint">None</span>
        )}
        <div className="flex flex-col gap-1">
          <button type="button" onClick={onPick} className="text-[11px] font-semibold uppercase tracking-[0.08em] text-orange-ink">
            Choose
          </button>
          {asset && (
            <button type="button" onClick={onClear} className="text-[11px] text-ink-muted underline">
              Clear
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export function ArticleForm({
  article,
  featuredMedia,
  ogMedia,
  tagIds,
  categories,
  authors,
  tags,
  media,
  role,
  previewUrl,
}: {
  article: Article | null;
  featuredMedia: MediaAsset | null;
  ogMedia: MediaAsset | null;
  tagIds: string[];
  categories: Category[];
  authors: Author[];
  tags: Tag[];
  media: MediaAsset[];
  role: EditorRole;
  previewUrl: string | null;
}) {
  const [state, formAction, pending] = useActionState(saveArticleAction, INITIAL);
  const [headline, setHeadline] = useState(article?.headline ?? "");
  const [slug, setSlug] = useState(article?.slug ?? "");
  const [slugTouched, setSlugTouched] = useState(Boolean(article));
  const [featured, setFeatured] = useState<MediaAsset | null>(featuredMedia);
  const [og, setOg] = useState<MediaAsset | null>(ogMedia);
  const [picking, setPicking] = useState<"featured" | "og" | null>(null);
  const [seoTitle, setSeoTitle] = useState(article?.seo.title ?? "");
  const [seoDescription, setSeoDescription] = useState(article?.seo.description ?? "");
  const [standfirst, setStandfirst] = useState(article?.standfirst ?? "");

  const canPublish = role === "admin" || role === "editor";
  const activeSections = categories.filter(({ isActive, slug }) => isActive && slug !== "latest-news");
  const [primarySectionId, setPrimarySectionId] = useState(article?.categoryId ?? "");
  const selectedSections = new Set(article?.secondaryCategoryIds ?? []);
  const selectedTags = new Set(tagIds);
  const ogAsset = og ?? featured;
  const previewImage = ogAsset ? mediaUrl(ogAsset, "medium") : null;

  return (
    <form action={formAction} className="grid gap-6 lg:grid-cols-12">
      <input type="hidden" name="id" value={article?.id ?? ""} />
      <input type="hidden" name="featuredMediaId" value={featured?.id ?? ""} />
      <input type="hidden" name="ogMediaId" value={og?.id ?? ""} />

      <div className="space-y-4 lg:col-span-8">
        {state.message && (
          <p className="border border-red-300 bg-red-50 px-3 py-2 text-[13px] text-red-800">{state.message}</p>
        )}
        {state.errors.contentJson && (
          <p className="border border-red-300 bg-red-50 px-3 py-2 text-[13px] text-red-800">{state.errors.contentJson}</p>
        )}

        <Field label="Headline" error={state.errors.headline}>
          <input
            name="headline"
            value={headline}
            onChange={(event) => {
              setHeadline(event.target.value);
              if (!slugTouched) setSlug(slugify(event.target.value));
            }}
            className="input text-[18px] font-semibold"
            required
          />
        </Field>

        <Field label="Standfirst" error={state.errors.standfirst} hint="One or two sentences under the headline.">
          <textarea
            name="standfirst"
            value={standfirst}
            onChange={(event) => setStandfirst(event.target.value)}
            rows={2}
            className="textarea"
          />
        </Field>

        <Field label="Body" error={state.errors.contentJson}>
          <RichTextEditor
            name="contentJson"
            initialJson={JSON.stringify(article?.contentJson ?? { type: "doc", content: [{ type: "paragraph" }] })}
            assets={media}
          />
        </Field>

        <Field label="Correction note" error={state.errors.correctionNote} hint="Only when correcting a published article.">
          <textarea name="correctionNote" defaultValue={article?.correctionNote ?? ""} rows={2} className="textarea" />
        </Field>

        <Field
          label="Editorial disclosure"
          error={state.errors.editorialDisclosure}
          hint="Funding, affiliation or interest that readers should know about."
        >
          <textarea name="editorialDisclosure" defaultValue={article?.editorialDisclosure ?? ""} rows={2} className="textarea" />
        </Field>
      </div>

      <aside className="space-y-4 lg:col-span-4">
        <div className="space-y-3 border border-rule bg-white p-4">
          <Field label="Slug" error={state.errors.slug}>
            <input
              name="slug"
              value={slug}
              onChange={(event) => {
                setSlug(event.target.value);
                setSlugTouched(true);
              }}
              className="input font-mono text-[12px]"
              required
            />
          </Field>

          <Field label="Primary section" error={state.errors.categoryId}>
            <select name="categoryId" value={primarySectionId} onChange={(event) => setPrimarySectionId(event.target.value)} className="select" required>
              <option value="">Choose a section</option>
              {activeSections.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </select>
          </Field>

          <fieldset>
            <legend className="text-[11px] font-bold uppercase tracking-[0.1em] text-ink-muted">Additional sections</legend>
            <p className="mt-1 text-[11px] text-ink-faint">List this story in other relevant sections.</p>
            <div className="mt-1 max-h-36 space-y-1 overflow-y-auto border border-rule p-2">
              {activeSections.map((section) => (
                <label key={section.id} className={section.id === primarySectionId ? "hidden" : "flex items-center gap-2 text-[12px]"}>
                  <input type="checkbox" name="secondaryCategoryIds" value={section.id}
                    defaultChecked={selectedSections.has(section.id)} disabled={section.id === primarySectionId} />
                  {section.name}
                </label>
              ))}
            </div>
            {state.errors.secondaryCategoryIds && <p className="mt-1 text-[11px] text-red-700">{state.errors.secondaryCategoryIds}</p>}
          </fieldset>

          <Field label="Byline" error={state.errors.authorId}>
            <select name="authorId" defaultValue={article?.authorId ?? ""} className="select">
              <option value="">Newsroom desk</option>
              {authors.map((author) => (
                <option key={author.id} value={author.id}>
                  {author.name}
                </option>
              ))}
            </select>
          </Field>

          <MediaSlot
            label="Featured image"
            asset={featured}
            onPick={() => setPicking("featured")}
            onClear={() => setFeatured(null)}
          />
          <MediaSlot label="Social image" asset={og} onPick={() => setPicking("og")} onClear={() => setOg(null)} />

          <fieldset>
            <legend className="text-[11px] font-bold uppercase tracking-[0.1em] text-ink-muted">Tags</legend>
            <div className="mt-1 max-h-36 space-y-1 overflow-y-auto border border-rule p-2">
              {tags.length === 0 && <p className="text-[11px] text-ink-faint">No tags yet.</p>}
              {tags.map((tag) => (
                <label key={tag.id} className="flex items-center gap-2 text-[12px] text-ink-body">
                  <input type="checkbox" name="tagIds" value={tag.id} defaultChecked={selectedTags.has(tag.id)} />
                  {tag.name}
                </label>
              ))}
            </div>
          </fieldset>

          <div className="space-y-1 text-[12px]">
            <label className="flex items-center gap-2">
              <input type="checkbox" name="isFeatured" defaultChecked={article?.isFeatured ?? false} /> Featured in sections
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" name="isEditorsPick" defaultChecked={article?.isEditorsPick ?? false} /> Editor&apos;s pick
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" name="isBreakingCandidate" defaultChecked={article?.isBreakingCandidate ?? false} />{" "}
              Breaking candidate
            </label>
          </div>
        </div>

        <div className="space-y-3 border border-rule bg-white p-4">
          <p className="text-[11px] font-bold uppercase tracking-[0.1em] text-ink-muted">Search and social</p>
          <Field label="SEO title" error={state.errors.seoTitle} hint={`${seoTitle.length}/70`}>
            <input
              name="seoTitle"
              value={seoTitle}
              onChange={(event) => setSeoTitle(event.target.value)}
              className="input"
              maxLength={70}
            />
          </Field>
          <Field label="SEO description" error={state.errors.seoDescription} hint={`${seoDescription.length}/200`}>
            <textarea
              name="seoDescription"
              value={seoDescription}
              onChange={(event) => setSeoDescription(event.target.value)}
              rows={3}
              className="textarea"
              maxLength={200}
            />
          </Field>
          <Field label="Canonical URL" error={state.errors.canonicalUrl}>
            <input name="canonicalUrl" defaultValue={article?.seo.canonicalUrl ?? ""} className="input" />
          </Field>
          <label className="flex items-center gap-2 text-[12px]">
            <input type="checkbox" name="noindex" defaultChecked={article?.seo.noindex ?? false} /> Exclude from search engines
          </label>

          <div className="border border-rule bg-cream">
            {previewImage ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={previewImage} alt="" className="aspect-[1200/630] w-full object-cover" />
            ) : (
              <div className="flex aspect-[1200/630] items-center justify-center text-[11px] text-ink-faint">
                Social image preview
              </div>
            )}
            <div className="p-3">
              <p className="text-[10px] uppercase tracking-[0.12em] text-ink-faint">news.sautimtaani.site</p>
              <p className="mt-1 font-serif text-[16px] font-semibold leading-snug text-navy">
                {seoTitle || headline || "Headline preview"}
              </p>
              <p className="mt-1 line-clamp-2 text-[12px] leading-5 text-ink-muted">
                {seoDescription || standfirst || "A short standfirst appears here."}
              </p>
            </div>
          </div>
        </div>

        <div className="space-y-3 border border-rule bg-white p-4">
          <Field label="Schedule for (East Africa Time)" error={state.errors.scheduledFor}>
            <input
              type="datetime-local"
              name="scheduledFor"
              defaultValue={article?.scheduledFor ? nairobiWallTime(article.scheduledFor) : ""}
              className="input"
            />
          </Field>

          <div className="flex flex-wrap gap-2">
            <button type="submit" name="intent" value="save" disabled={pending} className="btn btn-ghost">
              {pending ? "Saving…" : "Save draft"}
            </button>
            {article?.status === "draft" && (
              <button type="submit" name="intent" value="review" disabled={pending} className="btn btn-ghost">
                Submit for review
              </button>
            )}
            {canPublish && (
              <>
                <button type="submit" name="intent" value="publish" disabled={pending} className="btn btn-primary">
                  Publish now
                </button>
                <button type="submit" name="intent" value="schedule" disabled={pending} className="btn btn-ghost">
                  Schedule
                </button>
              </>
            )}
            {article && canPublish && article.status !== "archived" && (
              <button type="submit" name="intent" value="archive" disabled={pending} className="btn btn-ghost">
                Archive
              </button>
            )}
            {article && role === "admin" && (
              <button
                type="submit"
                name="intent"
                value="delete"
                disabled={pending}
                onClick={(event) => {
                  if (!window.confirm("Delete this article permanently?")) event.preventDefault();
                }}
                className="text-[11px] font-semibold uppercase tracking-[0.1em] text-red-700"
              >
                Delete
              </button>
            )}
          </div>

          {previewUrl && (
            <Link href={previewUrl} target="_blank" className="block text-[12px] text-navy underline underline-offset-4">
              Open secure preview
            </Link>
          )}
          {article?.publishedAt && (
            <Link href={`/news/${article.slug}`} target="_blank" className="block text-[12px] text-navy underline underline-offset-4">
              View published article
            </Link>
          )}
        </div>
      </aside>

      {picking && (
        <MediaPicker
          assets={media}
          title={picking === "featured" ? "Featured image" : "Social image"}
          onSelect={(asset) => {
            if (picking === "featured") setFeatured(asset);
            else setOg(asset);
            setPicking(null);
          }}
          onClose={() => setPicking(null)}
        />
      )}
    </form>
  );
}
