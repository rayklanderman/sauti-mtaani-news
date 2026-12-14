"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { requireActor } from "@/lib/auth/session";
import { getRepository } from "@/lib/data";
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from "@/lib/data/errors";
import type { Actor } from "@/lib/data/types";
import type { EditorRole } from "@/lib/types";
import {
  authorFormSchema,
  breakingFormSchema,
  categoryFormSchema,
  settingsFormSchema,
} from "@/lib/validation/schemas";

function ensureRole(actor: Actor, roles: EditorRole[], message: string) {
  if (!roles.includes(actor.role)) throw new Error(message);
}

function invalid(path: string, error: z.ZodError): never {
  redirect(`${path}?error=${encodeURIComponent(error.issues[0]?.message ?? "Check the form values.")}`);
}

function failed(path: string, error: unknown): never {
  const message =
    error instanceof ForbiddenError ||
    error instanceof NotFoundError ||
    error instanceof ConflictError ||
    error instanceof ValidationError
      ? error.message
      : null;
  if (!message) console.error("[admin] action failed", error);
  redirect(`${path}?error=${encodeURIComponent(message ?? "Something went wrong. Try again.")}`);
}

const idSchema = z.string().uuid("That record identifier is invalid.");
const tagSchema = z.object({
  name: z.string().trim().min(2, "Tag names need at least 2 characters.").max(64, "Tag names cannot exceed 64 characters."),
});
const subscriberSchema = z.object({
  id: idSchema,
  status: z.enum(["pending", "confirmed", "unsubscribed"]),
});
const editorRoleSchema = z.object({
  userId: z.string().uuid("Enter the Supabase auth user ID as a UUID."),
  role: z.enum(["admin", "editor", "contributor"]),
  displayName: z.string().trim().min(2, "Add a display name.").max(120),
});

/* Categories ---------------------------------------------------------------- */

export async function saveCategoryAction(formData: FormData) {
  const actor = await requireActor();
  ensureRole(actor, ["admin", "editor"], "Only editors can manage categories.");

  const parsed = categoryFormSchema.safeParse({
    id: formData.get("id") ?? "",
    slug: formData.get("slug"),
    name: formData.get("name"),
    description: formData.get("description"),
    seoTitle: formData.get("seoTitle"),
    seoDescription: formData.get("seoDescription"),
    position: formData.get("position"),
    isActive: formData.get("isActive") ?? false,
  });
  if (!parsed.success) invalid("/admin/categories", parsed.error);

  const { id, ...input } = parsed.data;
  try {
    await (await getRepository()).upsertCategory(input, id ?? null, actor);
  } catch (error) {
    failed("/admin/categories", error);
  }
  revalidatePath("/admin/categories");
  redirect("/admin/categories?saved=1");
}

export async function deleteCategoryAction(formData: FormData) {
  const actor = await requireActor();
  ensureRole(actor, ["admin", "editor"], "Only editors can manage categories.");

  const parsed = idSchema.safeParse(formData.get("id"));
  if (!parsed.success) invalid("/admin/categories", parsed.error);

  try {
    await (await getRepository()).deleteCategory(parsed.data, actor);
  } catch (error) {
    failed("/admin/categories", error);
  }
  revalidatePath("/admin/categories");
  redirect("/admin/categories?saved=1");
}

/* Tags ---------------------------------------------------------------------- */

export async function saveTagAction(formData: FormData) {
  const actor = await requireActor();
  ensureRole(actor, ["admin", "editor", "contributor"], "Only newsroom staff can manage tags.");

  const parsed = tagSchema.safeParse({ name: formData.get("name") });
  if (!parsed.success) invalid("/admin/tags", parsed.error);

  try {
    await (await getRepository()).createTag(parsed.data.name, actor);
  } catch (error) {
    failed("/admin/tags", error);
  }
  revalidatePath("/admin/tags");
  redirect("/admin/tags?saved=1");
}

export async function deleteTagAction(formData: FormData) {
  const actor = await requireActor();
  ensureRole(actor, ["admin", "editor", "contributor"], "Only newsroom staff can manage tags.");

  const parsed = idSchema.safeParse(formData.get("id"));
  if (!parsed.success) invalid("/admin/tags", parsed.error);

  try {
    await (await getRepository()).deleteTag(parsed.data, actor);
  } catch (error) {
    failed("/admin/tags", error);
  }
  revalidatePath("/admin/tags");
  redirect("/admin/tags?saved=1");
}

/* Authors ------------------------------------------------------------------- */

export async function saveAuthorAction(formData: FormData) {
  const actor = await requireActor();
  ensureRole(actor, ["admin", "editor"], "Only editors can manage authors.");

  const parsed = authorFormSchema.safeParse({
    id: formData.get("id") ?? "",
    slug: formData.get("slug"),
    name: formData.get("name"),
    title: formData.get("title"),
    bio: formData.get("bio"),
    email: formData.get("email"),
    avatarUrl: formData.get("avatarUrl"),
    isActive: formData.get("isActive") ?? false,
  });
  if (!parsed.success) invalid("/admin/authors", parsed.error);

  const { id, ...input } = parsed.data;
  try {
    await (await getRepository()).upsertAuthor(input, id ?? null, actor);
  } catch (error) {
    failed("/admin/authors", error);
  }
  revalidatePath("/admin/authors");
  redirect("/admin/authors?saved=1");
}

export async function deleteAuthorAction(formData: FormData) {
  const actor = await requireActor();
  ensureRole(actor, ["admin", "editor"], "Only editors can manage authors.");

  const parsed = idSchema.safeParse(formData.get("id"));
  if (!parsed.success) invalid("/admin/authors", parsed.error);

  try {
    await (await getRepository()).deleteAuthor(parsed.data, actor);
  } catch (error) {
    failed("/admin/authors", error);
  }
  revalidatePath("/admin/authors");
  redirect("/admin/authors?saved=1");
}

/* Breaking news ------------------------------------------------------------- */

export async function saveBreakingAction(formData: FormData) {
  const actor = await requireActor();
  ensureRole(actor, ["admin", "editor"], "Only editors can manage the breaking-news ticker.");

  const parsed = breakingFormSchema.safeParse({
    id: formData.get("id") ?? "",
    text: formData.get("text"),
    articleId: formData.get("articleId") ?? "",
    url: formData.get("url"),
    priority: formData.get("priority"),
    isActive: formData.get("isActive") ?? false,
    startsAt: formData.get("startsAt"),
    endsAt: formData.get("endsAt"),
  });
  if (!parsed.success) invalid("/admin/breaking", parsed.error);

  const { id, ...input } = parsed.data;
  try {
    await (await getRepository()).upsertBreaking(input, id ?? null, actor);
  } catch (error) {
    failed("/admin/breaking", error);
  }
  revalidatePath("/admin/breaking");
  redirect("/admin/breaking?saved=1");
}

export async function deleteBreakingAction(formData: FormData) {
  const actor = await requireActor();
  ensureRole(actor, ["admin", "editor"], "Only editors can manage the breaking-news ticker.");

  const parsed = idSchema.safeParse(formData.get("id"));
  if (!parsed.success) invalid("/admin/breaking", parsed.error);

  try {
    await (await getRepository()).deleteBreaking(parsed.data, actor);
  } catch (error) {
    failed("/admin/breaking", error);
  }
  revalidatePath("/admin/breaking");
  redirect("/admin/breaking?saved=1");
}

/* Subscribers --------------------------------------------------------------- */

export async function updateSubscriberStatusAction(formData: FormData) {
  const actor = await requireActor();
  ensureRole(actor, ["admin", "editor"], "Only editors can manage subscribers.");

  const parsed = subscriberSchema.safeParse({
    id: formData.get("id"),
    status: formData.get("status"),
  });
  if (!parsed.success) invalid("/admin/subscribers", parsed.error);

  try {
    await (await getRepository()).updateSubscriberStatus(parsed.data.id, parsed.data.status, actor);
  } catch (error) {
    failed("/admin/subscribers", error);
  }
  revalidatePath("/admin/subscribers");
  redirect("/admin/subscribers?saved=1");
}

/* Settings ------------------------------------------------------------------ */

export async function updateSettingsAction(formData: FormData) {
  const actor = await requireActor();
  ensureRole(actor, ["admin"], "Only administrators can change site settings.");

  const parsed = settingsFormSchema.safeParse({
    siteName: formData.get("siteName"),
    tagline: formData.get("tagline"),
    contactEmail: formData.get("contactEmail"),
    civicUrl: formData.get("civicUrl"),
    pollUrl: formData.get("pollUrl"),
    pollResultsUrl: formData.get("pollResultsUrl"),
    pollMethodologyUrl: formData.get("pollMethodologyUrl"),
    pollContextNote: formData.get("pollContextNote"),
    pollDataCheckedAt: formData.get("pollDataCheckedAt"),
    breakingEnabled: formData.get("breakingEnabled") ?? false,
    newsletterConsentVersion: formData.get("newsletterConsentVersion"),
    newsletterConsentText: formData.get("newsletterConsentText"),
    newsletterDoubleOptIn: formData.get("newsletterDoubleOptIn") ?? false,
    defaultSeoDescription: formData.get("defaultSeoDescription"),
    footerNote: formData.get("footerNote"),
    maintenanceMessage: formData.get("maintenanceMessage"),
  });
  if (!parsed.success) invalid("/admin/settings", parsed.error);

  try {
    await (await getRepository()).updateSettings(parsed.data, actor);
  } catch (error) {
    failed("/admin/settings", error);
  }
  revalidatePath("/admin/settings");
  redirect("/admin/settings?saved=1");
}

/* Newsroom roles ------------------------------------------------------------ */

export async function saveEditorRoleAction(formData: FormData) {
  const actor = await requireActor();
  ensureRole(actor, ["admin"], "Only administrators can manage newsroom roles.");

  const parsed = editorRoleSchema.safeParse({
    userId: formData.get("userId"),
    role: formData.get("role"),
    displayName: formData.get("displayName"),
  });
  if (!parsed.success) invalid("/admin/users", parsed.error);

  try {
    await (await getRepository()).upsertEditorRole(
      parsed.data.userId,
      parsed.data.role,
      parsed.data.displayName,
      actor,
    );
  } catch (error) {
    failed("/admin/users", error);
  }
  revalidatePath("/admin/users");
  redirect("/admin/users?saved=1");
}

export async function removeEditorRoleAction(formData: FormData) {
  const actor = await requireActor();
  ensureRole(actor, ["admin"], "Only administrators can manage newsroom roles.");

  const parsed = idSchema.safeParse(formData.get("userId"));
  if (!parsed.success) invalid("/admin/users", parsed.error);

  try {
    await (await getRepository()).removeEditorRole(parsed.data, actor);
  } catch (error) {
    failed("/admin/users", error);
  }
  revalidatePath("/admin/users");
  redirect("/admin/users?saved=1");
}
