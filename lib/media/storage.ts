import fs from "node:fs/promises";
import path from "node:path";

import { resolveDataSource, serverEnv, supabaseAdminConfigured } from "@/lib/env.server";
import type { MediaAsset } from "@/lib/types";
import { supabaseAdmin } from "@/lib/supabase/admin";

import type { ProcessedImage } from "./process";

const BUCKET = "news-media";

export interface StoredImage {
  storagePath: string;
  variants: MediaAsset["variants"];
}

function mediaRoot(): string {
  return path.resolve(process.cwd(), serverEnv.mediaDir);
}

function safeJoin(root: string, relative: string): string {
  const target = path.resolve(root, relative);
  const prefix = root.endsWith(path.sep) ? root : `${root}${path.sep}`;
  if (!target.startsWith(prefix)) throw new Error("Invalid media path.");
  return target;
}

export async function storeProcessedImage(id: string, processed: ProcessedImage): Promise<StoredImage> {
  const files: { filename: string; buffer: Buffer; mimeType: string }[] = [
    { filename: processed.original.filename, buffer: processed.original.buffer, mimeType: processed.original.mimeType },
    ...Object.values(processed.variants).map((variant) => ({
      filename: variant.filename,
      buffer: variant.buffer,
      mimeType: variant.mimeType,
    })),
  ];

  if (resolveDataSource() === "supabase") {
    if (!supabaseAdminConfigured()) {
      throw new Error("SUPABASE_SERVICE_ROLE_KEY is required to upload media.");
    }
    const admin = supabaseAdmin();
    for (const file of files) {
      const { error } = await admin.storage
        .from(BUCKET)
        .upload(`${id}/${file.filename}`, file.buffer, {
          contentType: file.mimeType,
          cacheControl: "31536000",
          upsert: true,
        });
      if (error) throw new Error(`Media upload failed: ${error.message}`);
    }
  } else {
    const dir = safeJoin(mediaRoot(), id);
    await fs.mkdir(dir, { recursive: true });
    for (const file of files) {
      await fs.writeFile(path.join(dir, file.filename), file.buffer);
    }
  }

  const variant = (name: keyof ProcessedImage["variants"]): MediaAsset["variants"][keyof MediaAsset["variants"]] => {
    const file = processed.variants[name];
    return {
      path: `${id}/${file.filename}`,
      width: file.width,
      height: file.height,
      mimeType: file.mimeType,
      bytes: file.bytes,
    };
  };

  return {
    storagePath: `${id}/${processed.original.filename}`,
    variants: {
      hero: variant("hero"),
      medium: variant("medium"),
      thumb: variant("thumb"),
      og: variant("og"),
      avif: variant("avif"),
    },
  };
}

export async function readMediaFile(storagePath: string): Promise<{ buffer: Buffer; contentType: string } | null> {
  const clean = storagePath.replace(/^\/+/, "");
  if (!clean || clean.includes("..")) return null;

  const extension = path.extname(clean).toLowerCase();
  const contentType =
    extension === ".webp"
      ? "image/webp"
      : extension === ".avif"
        ? "image/avif"
        : extension === ".png"
          ? "image/png"
          : extension === ".jpg" || extension === ".jpeg"
            ? "image/jpeg"
            : null;
  if (!contentType) return null;

  if (resolveDataSource() === "supabase") {
    if (!supabaseAdminConfigured()) return null;
    const { data, error } = await supabaseAdmin().storage.from(BUCKET).download(clean);
    if (error || !data) return null;
    return { buffer: Buffer.from(await data.arrayBuffer()), contentType };
  }

  try {
    const file = safeJoin(mediaRoot(), clean);
    return { buffer: await fs.readFile(file), contentType };
  } catch {
    return null;
  }
}

export async function deleteMediaFiles(id: string): Promise<void> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return;
  if (resolveDataSource() === "supabase") {
    if (!supabaseAdminConfigured()) return;
    const admin = supabaseAdmin();
    const { data } = await admin.storage.from(BUCKET).list(id);
    if (data?.length) {
      await admin.storage.from(BUCKET).remove(data.map((file) => `${id}/${file.name}`));
    }
    return;
  }
  try {
    await fs.rm(safeJoin(mediaRoot(), id), { recursive: true, force: true });
  } catch {
    // Nothing to remove.
  }
}
