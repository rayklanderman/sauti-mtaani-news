import fs from "node:fs/promises";
import path from "node:path";

import { resolveDataSource, serverEnv, supabaseAdminConfigured, supabaseConfigured } from "@/lib/env.server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { MediaAsset } from "@/lib/types";

import type { ProcessedImage } from "./process";

import { assertPromotable } from "./promotion-policy";

const PRIVATE_BUCKET = "news-media-private";
const PUBLIC_BUCKET = "news-media-public";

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

function requireAdmin() {
  if (!supabaseAdminConfigured()) {
    throw new Error("SUPABASE_SERVICE_ROLE_KEY is required for media storage operations.");
  }
  return supabaseAdmin();
}

export function publicStorageUrl(storagePath: string): string | null {
  if (!supabaseConfigured()) return null;
  const base = (serverEnv.supabaseUrl as string).replace(/\/+$/, "");
  return `${base}/storage/v1/object/public/${PUBLIC_BUCKET}/${storagePath}`;
}

/** Uploads the original and every derivative into the PRIVATE bucket only. */
export async function storeProcessedImage(id: string, processed: ProcessedImage): Promise<StoredImage> {
  const files = [
    { filename: processed.original.filename, buffer: processed.original.buffer, mimeType: processed.original.mimeType },
    ...Object.values(processed.variants).map((variant) => ({
      filename: variant.filename,
      buffer: variant.buffer,
      mimeType: variant.mimeType,
    })),
  ];

  if (resolveDataSource() === "supabase") {
    const admin = requireAdmin();
    for (const file of files) {
      const { error } = await admin.storage
        .from(PRIVATE_BUCKET)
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

  const variant = (name: keyof ProcessedImage["variants"]) => {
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

/**
 * Copies approved derivatives from the private bucket into the public bucket.
 * This is the ONLY path that can create public media. Originals are never
 * copied. Called exclusively by the publication workflow (service role).
 */
export async function promoteMediaFiles(asset: MediaAsset, scopedEditorialUse = false): Promise<MediaAsset["variants"]> {
  assertPromotable(asset, scopedEditorialUse);

  if (!asset.storagePath.startsWith(`${asset.id}/original.`)) {
    throw new Error(`Media ${asset.id} has an invalid private storage identity.`);
  }

  const derivatives: Record<string, string> = {
    hero: "hero.webp",
    medium: "medium.webp",
    thumb: "thumb.webp",
    og: "og.jpg",
    avif: "hero.avif",
  };

  for (const [key, variant] of Object.entries(asset.variants)) {
    if (!variant) continue;
    const expected = derivatives[key];
    if (!expected) throw new Error(`Refusing to promote unknown derivative key: ${key}`);
    if (variant.path !== `${asset.id}/${expected}`) {
      throw new Error(`Refusing to promote a variant that does not belong to media ${asset.id}.`);
    }
  }

  if (resolveDataSource() !== "supabase") {
    const variants: MediaAsset["variants"] = {};
    for (const [key, variant] of Object.entries(asset.variants)) {
      if (!variant) continue;
      variants[key as keyof MediaAsset["variants"]] = { ...variant, publicUrl: `/media/${variant.path}` };
    }
    return variants;
  }

  const admin = requireAdmin();
  const next: MediaAsset["variants"] = {};

  for (const [key, variant] of Object.entries(asset.variants)) {
    if (!variant) continue;
    const expected = derivatives[key];
    if (!expected) continue;
    const { data, error } = await admin.storage.from(PRIVATE_BUCKET).download(variant.path);
    if (error || !data) throw new Error(`Could not read derivative ${variant.path}: ${error?.message ?? "missing"}`);

    const buffer = Buffer.from(await data.arrayBuffer());
    const { error: uploadError } = await admin.storage
      .from(PUBLIC_BUCKET)
      .upload(variant.path, buffer, {
        contentType: variant.mimeType,
        cacheControl: "31536000",
        upsert: true,
      });
    if (uploadError) throw new Error(`Could not promote ${variant.path}: ${uploadError.message}`);

    const url = publicStorageUrl(variant.path);
    next[key as keyof MediaAsset["variants"]] = { ...variant, ...(url ? { publicUrl: url } : {}) };
  }

  return next;
}

export async function verifyScheduledDerivatives(asset: MediaAsset, scopedEditorialUse: boolean): Promise<void> {
  assertPromotable(asset, scopedEditorialUse);
  if (asset.isPublic) return;
  if (!asset.variants.hero || !asset.variants.og) throw new Error("Required image derivatives are missing.");
  for (const variant of Object.values(asset.variants)) {
    if (!variant) continue;
    if (resolveDataSource() === "filesystem") {
      await fs.access(safeJoin(mediaRoot(), variant.path));
    } else {
      const { data, error } = await requireAdmin().storage.from(PRIVATE_BUCKET).download(variant.path);
      if (error || !data) throw new Error("A required image derivative could not be opened.");
    }
  }
}

export async function removePublicDerivatives(asset: MediaAsset): Promise<void> {
  if (resolveDataSource() !== "supabase") return;
  const admin = requireAdmin();
  const paths = Object.values(asset.variants)
    .map((variant) => variant?.path)
    .filter((value): value is string => Boolean(value));
  if (paths.length) {
    await admin.storage.from(PUBLIC_BUCKET).remove(paths);
  }
}

export async function readMediaFile(
  storagePath: string,
  userClient?: Awaited<ReturnType<typeof createSupabaseServerClient>>
): Promise<{ buffer: Buffer; contentType: string } | null> {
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
    // Public derivatives: read only from the public bucket. A missing object
    // or failed public read must not cause a second read from private storage.
    if (!userClient) {
      const publicUrl = publicStorageUrl(clean);
      if (publicUrl) {
        try {
          const response = await fetch(publicUrl, { cache: "no-store" });
          if (response.ok) return { buffer: Buffer.from(await response.arrayBuffer()), contentType };
        } catch {
          return null;
        }
      }
      return null;
    }

    // Private originals and draft derivatives: read only through the requesting
    // user's client so Storage row-level security enforces uploader/editor rules.
    // Never probe the public bucket for private paths. Never fall back to the
    // service role for private files.
    try {
      const { data, error } = await userClient.storage.from(PRIVATE_BUCKET).download(clean);
      if (error || !data) return null;
      return { buffer: Buffer.from(await data.arrayBuffer()), contentType };
    } catch {
      return null;
    }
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
    for (const bucket of [PRIVATE_BUCKET, PUBLIC_BUCKET]) {
      const { data } = await admin.storage.from(bucket).list(id);
      if (data?.length) {
        await admin.storage.from(bucket).remove(data.map((file) => `${id}/${file.name}`));
      }
    }
    return;
  }

  try {
    await fs.rm(safeJoin(mediaRoot(), id), { recursive: true, force: true });
  } catch {
    // Nothing to remove.
  }
}
