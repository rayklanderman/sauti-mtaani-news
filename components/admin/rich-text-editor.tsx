"use client";

import { Placeholder } from "@tiptap/extensions";
import { TableKit } from "@tiptap/extension-table";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { useState } from "react";

import { Embed, EvidenceCard, Figure, Pullquote, Stats } from "@/components/admin/editor-nodes";
import { MediaPicker } from "@/components/admin/media-picker";
import { mediaUrl } from "@/lib/content/media-url";
import type { MediaAsset, RichTextDoc, StatItem } from "@/lib/types";

type Panel = "link" | "embed" | "stats" | null;

const EMPTY_DOC: RichTextDoc = { type: "doc", content: [{ type: "paragraph" }] };

function parseDoc(value: string): RichTextDoc {
  try {
    const parsed = JSON.parse(value) as RichTextDoc;
    return parsed?.type === "doc" && Array.isArray(parsed.content) ? parsed : EMPTY_DOC;
  } catch {
    return EMPTY_DOC;
  }
}

function providerFor(url: string): "youtube" | "vimeo" | "x" | "facebook" | "instagram" {
  if (/vimeo\.com/i.test(url)) return "vimeo";
  if (/(^|\/\/)(www\.)?(x|twitter)\.com/i.test(url)) return "x";
  if (/facebook\.com|fb\.watch/i.test(url)) return "facebook";
  if (/instagram\.com/i.test(url)) return "instagram";
  return "youtube";
}

export function RichTextEditor({
  name,
  initialJson,
  assets,
  onChange,
}: {
  name: string;
  initialJson: string;
  assets: MediaAsset[];
  onChange?: (json: string) => void;
}) {
  const [json, setJson] = useState(initialJson);
  const [panel, setPanel] = useState<Panel>(null);
  const [picking, setPicking] = useState(false);
  const [url, setUrl] = useState("");
  const [statsLines, setStatsLines] = useState("");
  const [statsTitle, setStatsTitle] = useState("");

  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({ heading: { levels: [2, 3] }, link: { openOnClick: false } }),
      Placeholder.configure({ placeholder: "Write the report…" }),
      TableKit.configure({ table: { resizable: false } }),
      Figure,
      Embed,
      Stats,
      Pullquote,
      EvidenceCard,
    ],
    content: parseDoc(initialJson),
    editorProps: {
      attributes: {
        class: "prose-editorial min-h-[360px] px-4 py-4 focus:outline-none",
      },
    },
    onUpdate: ({ editor: instance }) => {
      const next = JSON.stringify(instance.getJSON());
      setJson(next);
      onChange?.(next);
    },
  });

  if (!editor) return <div className="border border-rule bg-white p-4 text-[13px] text-ink-faint">Loading editor…</div>;

  const button = (label: string, active: boolean, onClick: () => void, title?: string) => (
    <button
      key={label}
      type="button"
      title={title ?? label}
      onClick={onClick}
      className={`border px-2 py-1 text-[12px] font-semibold ${
        active ? "border-navy bg-navy text-white" : "border-rule bg-white text-ink-muted hover:border-navy hover:text-navy"
      }`}
    >
      {label}
    </button>
  );

  const insertFigure = (asset: MediaAsset) => {
    editor
      .chain()
      .focus()
      .insertContent({
        type: "figure",
        attrs: {
          src: mediaUrl(asset, "hero") ?? "",
          srcSet: "",
          sizes: "(min-width: 1024px) 720px, 100vw",
          width: asset.width,
          height: asset.height,
          alt: asset.altText,
          caption: asset.caption ?? "",
          credit: asset.credit ?? "",
          creditUrl: asset.creditUrl ?? "",
          mediaId: asset.id,
          imageRef: "",
        },
      })
      .run();
    setPicking(false);
  };

  return (
    <div className="border border-rule bg-white">
      <input type="hidden" name={name} value={json} readOnly />

      <div className="flex flex-wrap gap-1 border-b border-rule bg-cream p-2">
        {button("B", editor.isActive("bold"), () => editor.chain().focus().toggleBold().run(), "Bold")}
        {button("I", editor.isActive("italic"), () => editor.chain().focus().toggleItalic().run(), "Italic")}
        {button("S", editor.isActive("strike"), () => editor.chain().focus().toggleStrike().run(), "Strikethrough")}
        {button("H2", editor.isActive("heading", { level: 2 }), () => editor.chain().focus().toggleHeading({ level: 2 }).run())}
        {button("H3", editor.isActive("heading", { level: 3 }), () => editor.chain().focus().toggleHeading({ level: 3 }).run())}
        {button("• List", editor.isActive("bulletList"), () => editor.chain().focus().toggleBulletList().run())}
        {button("1. List", editor.isActive("orderedList"), () => editor.chain().focus().toggleOrderedList().run())}
        {button("Quote", editor.isActive("blockquote"), () => editor.chain().focus().toggleBlockquote().run())}
        {button("Pullquote", editor.isActive("pullquote"), () => editor.chain().focus().toggleNode("pullquote", "paragraph").run())}
        {button("Rule", false, () => editor.chain().focus().setHorizontalRule().run(), "Horizontal rule")}
        {button("Table", editor.isActive("table"), () => editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run())}
        {button("Link", editor.isActive("link"), () => setPanel(panel === "link" ? null : "link"))}
        {button("Photo", false, () => setPicking(true), "Insert a photograph from the library")}
        {button("Embed", false, () => setPanel(panel === "embed" ? null : "embed"), "YouTube or social embed")}
        {button("Stats", false, () => setPanel(panel === "stats" ? null : "stats"), "Statistical panel")}
        {button("Undo", false, () => editor.chain().focus().undo().run())}
        {button("Redo", false, () => editor.chain().focus().redo().run())}
      </div>

      {editor.isActive("table") && (
        <div className="flex flex-wrap gap-1 border-b border-rule bg-white px-2 py-1.5 text-[11px]">
          <button type="button" onClick={() => editor.chain().focus().addRowAfter().run()} className="underline">Add row</button>
          <button type="button" onClick={() => editor.chain().focus().addColumnAfter().run()} className="underline">Add column</button>
          <button type="button" onClick={() => editor.chain().focus().deleteRow().run()} className="underline">Delete row</button>
          <button type="button" onClick={() => editor.chain().focus().deleteColumn().run()} className="underline">Delete column</button>
          <button type="button" onClick={() => editor.chain().focus().deleteTable().run()} className="text-red-700 underline">Delete table</button>
        </div>
      )}

      {panel === "link" && (
        <div className="flex flex-wrap items-center gap-2 border-b border-rule bg-cream px-3 py-2">
          <input
            value={url}
            onChange={(event) => setUrl(event.target.value)}
            placeholder="https://…"
            className="input max-w-sm"
          />
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              if (!url) return;
              editor.chain().focus().extendMarkRange("link").setLink({ href: url }).run();
              setUrl("");
              setPanel(null);
            }}
          >
            Apply link
          </button>
          <button type="button" className="btn btn-ghost" onClick={() => editor.chain().focus().unsetLink().run()}>
            Remove link
          </button>
        </div>
      )}

      {panel === "embed" && (
        <div className="flex flex-wrap items-center gap-2 border-b border-rule bg-cream px-3 py-2">
          <input
            value={url}
            onChange={(event) => setUrl(event.target.value)}
            placeholder="https://www.youtube.com/watch?v=…"
            className="input max-w-md"
          />
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              if (!url) return;
              editor
                .chain()
                .focus()
                .insertContent({ type: "embed", attrs: { provider: providerFor(url), url, title: "", caption: "" } })
                .run();
              setUrl("");
              setPanel(null);
            }}
          >
            Insert embed
          </button>
        </div>
      )}

      {panel === "stats" && (
        <div className="space-y-2 border-b border-rule bg-cream px-3 py-2">
          <input
            value={statsTitle}
            onChange={(event) => setStatsTitle(event.target.value)}
            placeholder="Panel title, e.g. Bursary disbursement"
            className="input max-w-md"
          />
          <textarea
            value={statsLines}
            onChange={(event) => setStatsLines(event.target.value)}
            rows={3}
            placeholder={"One per line: value | label | optional note\nKES 12.4m | Disbursed in 2026 | Source: county treasury"}
            className="textarea w-full max-w-xl"
          />
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              const items: StatItem[] = statsLines
                .split("\n")
                .map((line) => line.split("|").map((part) => part.trim()))
                .filter((parts) => parts[0] && parts[1])
                .map((parts) => ({ value: parts[0]!, label: parts[1]!, ...(parts[2] ? { note: parts[2] } : {}) }));
              if (!items.length) return;
              editor.chain().focus().insertContent({ type: "stats", attrs: { title: statsTitle, items } }).run();
              setStatsTitle("");
              setStatsLines("");
              setPanel(null);
            }}
          >
            Insert panel
          </button>
        </div>
      )}

      <EditorContent editor={editor} />

      {picking && (
        <MediaPicker
          assets={assets}
          title="Insert a photograph"
          onSelect={insertFigure}
          onClose={() => setPicking(false)}
        />
      )}
    </div>
  );
}
