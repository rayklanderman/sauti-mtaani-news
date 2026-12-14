"use server";

import { randomUUID } from "node:crypto";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { requireActor } from "@/lib/auth/session";
import { getRepository } from "@/lib/data";
import { publishMediaAssets } from "@/lib/publishing";
import { ImageValidationError, processImage } from "@/lib/media/process";
import { deleteMediaFiles, storeProcessedImage } from "@/lib/media/storage";
import type { MediaAsset } from "@/lib/types";
import { mediaMetaSchema } from "@/lib/validation/schemas";

function fail(message: string): never {
  redirect(`/admin/media?error=${encodeURIComponent(message)}`);
}

export async function uploadMediaAction(formData: FormData): Promise<void> {
  const actor = await requireActor();

  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) fail("Choose an image file to upload.");

  const altText = String(formData.get("altText") ?? "").trim();
  if (altText.length < 2) fail("Alternative text is required before an image can be stored.");

  const rights = String(formData.get("rights") ?? "unknown");
  if (!["owned", "licensed", "cc-by", "public-domain", "third-party", "unknown"].includes(rights)) {
    fail("Choose a valid rights status.");
  }

  const buffer = Buffer.from(await file.arrayBuffer());

  let processed;
  try {
    processed = await processImage(buffer);
  } catch (error) {
    fail(error instanceof ImageValidationError ? error.message : "That image could not be processed.");
  }

  const id = randomUUID();
  const stored = await storeProcessedImage(id, processed);
  const now = new Date().toISOString();

  const asset: MediaAsset = {
    id,
    storagePath: stored.storagePath,
    mimeType: processed.original.mimeType,
    width: processed.width,
    height: processed.height,
    bytes: processed.original.bytes,
    altText,
    caption: String(formData.get("caption") ?? "").trim() || null,
    credit: String(formData.get("credit") ?? "").trim() || null,
    creditUrl: String(formData.get("creditUrl") ?? "").trim() || null,
    sourceUrl: String(formData.get("sourceUrl") ?? "").trim() || null,
    rights: rights as MediaAsset["rights"],
    rightsNote: String(formData.get("rightsNote") ?? "").trim() || null,
    eventDate: null,
    variants: stored.variants,
    isPublic: false,
    publishedAt: null,
    uploadedBy: actor.id,
    createdAt: now,
    updatedAt: now,
  };

  let created: MediaAsset;
  try {
    created = await (await getRepository()).createMedia(asset, actor);
  } catch (error) {
    await deleteMediaFiles(id);
    fail(error instanceof Error ? error.message : "The image could not be recorded.");
  }

  revalidatePath("/admin/media");
  redirect(`/admin/media?saved=upload&id=${created.id}`);
}

export async function updateMediaAction(formData: FormData): Promise<void> {
  const actor = await requireActor();
  const id = String(formData.get("id") ?? "");
  if (!id) fail("Missing media identifier.");

  const parsed = mediaMetaSchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) {
    fail(parsed.error.issues[0]?.message ?? "Check the media details.");
  }

  const values = parsed.data;
  try {
    const repo = await getRepository();
    const existing = await repo.getMedia(id);
    if (!existing) fail("That image no longer exists.");
    await repo.updateMedia(
      id,
      {
        caption: values.caption,
        altText: values.altText,
        credit: values.credit,
        creditUrl: values.creditUrl,
        sourceUrl: values.sourceUrl,
        rights: values.rights,
        rightsNote: values.rightsNote,
        eventDate: values.eventDate,
        // Publication is only ever set by the promotion path, never by this form.
        isPublic: existing.isPublic,
      },
      actor,
    );
  } catch (error) {
    fail(error instanceof Error ? error.message : "The media details could not be saved.");
  }

  revalidatePath("/admin/media");
  redirect(`/admin/media?saved=details&id=${id}`);
}

export async function promoteMediaAction(formData: FormData): Promise<void> {
  const actor = await requireActor();
  if (!["admin", "editor"].includes(actor.role)) fail("Only editors can publish media.");

  const id = String(formData.get("id") ?? "");
  if (!id) fail("Missing media identifier.");

  try {
    await publishMediaAssets([id]);
  } catch (error) {
    fail(error instanceof Error ? error.message : "The image could not be promoted.");
  }

  revalidatePath("/admin/media");
  redirect(`/admin/media?saved=promoted&id=${id}`);
}

export async function deleteMediaAction(formData: FormData): Promise<void> {
  const actor = await requireActor();
  if (!["admin", "editor"].includes(actor.role)) fail("Only editors can delete media.");

  const id = String(formData.get("id") ?? "");
  if (!id) fail("Missing media identifier.");

  try {
    await (await getRepository()).deleteMedia(id, actor);
    await deleteMediaFiles(id);
  } catch (error) {
    fail(error instanceof Error ? error.message : "The image could not be deleted.");
  }

  revalidatePath("/admin/media");
  redirect("/admin/media?saved=deleted");
}
