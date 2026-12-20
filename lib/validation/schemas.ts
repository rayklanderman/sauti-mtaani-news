import { z } from "zod";

import { parseNairobiWallTime } from "@/lib/schedule";
import { canonicalArticleSlug } from "@/lib/site";

export const slugSchema = z
  .string()
  .trim()
  .min(3, "Slugs need at least 3 characters.")
  .max(120, "Slugs cannot exceed 120 characters.")
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Use lowercase letters, numbers and hyphens only.");

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Cannot exceed ${max} characters.`)
    .optional()
    .transform((value) => (value ? value : null));

const uuidField = z
  .string()
  .trim()
  .refine((value) => value === "" || z.string().uuid().safeParse(value).success, "Invalid identifier.")
  .transform((value) => (value ? value : null));

const checkbox = z
  .union([z.literal("on"), z.literal("true"), z.literal("false"), z.literal(""), z.boolean()])
  .optional()
  .transform((value) => value === "on" || value === "true" || value === true);

export const richTextSchema = z.object({
  type: z.literal("doc"),
  content: z.array(z.unknown()).max(4000),
});

export type RichTextPayload = z.infer<typeof richTextSchema>;

export const articleFormSchema = z.object({
  id: uuidField,
  slug: slugSchema,
  headline: z.string().trim().min(5, "Headlines need at least 5 characters.").max(220),
  standfirst: optionalText(1000),
  editorialDisclosure: optionalText(1000),
  categoryId: z.string().uuid("Choose a category."),
  authorId: uuidField,
  featuredMediaId: uuidField,
  ogMediaId: uuidField,
  contentJson: z.string().min(2, "The article body is empty."),
  seoTitle: optionalText(70),
  seoDescription: optionalText(200),
  canonicalUrl: z
    .string()
    .trim()
    .max(2048)
    .refine((value) => !value || /^https:\/\/[^\s]+$/i.test(value) || Boolean(canonicalArticleSlug(value)),
      "Canonical URLs must be absolute article URLs.")
    .transform((value) => (value ? value : null)),
  noindex: checkbox,
  correctionNote: optionalText(1000),
  isFeatured: checkbox,
  isEditorsPick: checkbox,
  isBreakingCandidate: checkbox,
  scheduledFor: z
    .string()
    .trim()
    .optional()
    .transform((value, context) => {
      if (!value) return null;
      const date = parseNairobiWallTime(value);
      if (date) return date;
      context.addIssue({ code: "custom", message: "Enter a valid time in East Africa Time." });
      return z.NEVER;
    }),
});

export type ArticleFormValues = z.infer<typeof articleFormSchema>;

export const categoryFormSchema = z.object({
  id: uuidField,
  slug: slugSchema,
  name: z.string().trim().min(2).max(80),
  description: optionalText(600),
  seoTitle: optionalText(70),
  seoDescription: optionalText(200),
  position: z.coerce.number().int().min(0).max(1000).default(0),
  isActive: checkbox,
});

export const authorFormSchema = z.object({
  id: uuidField,
  slug: slugSchema,
  name: z.string().trim().min(2).max(120),
  title: optionalText(120),
  bio: optionalText(1200),
  email: z
    .string()
    .trim()
    .max(254)
    .refine((value) => value === "" || /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value), "Enter a valid email address.")
    .transform((value) => (value ? value : null)),
  avatarUrl: z
    .string()
    .trim()
    .max(2048)
    .refine((value) => value === "" || /^https?:\/\//i.test(value), "Enter an absolute image URL.")
    .transform((value) => (value ? value : null)),
  isActive: checkbox,
});

export const mediaMetaSchema = z.object({
  caption: optionalText(1200),
  altText: z.string().trim().min(2, "Alternative text is required.").max(500),
  credit: optionalText(200),
  creditUrl: z
    .string()
    .trim()
    .max(2048)
    .refine((value) => value === "" || /^https?:\/\//i.test(value), "Credit links must be absolute URLs.")
    .transform((value) => (value ? value : null)),
  sourceUrl: z
    .string()
    .trim()
    .max(2048)
    .refine((value) => value === "" || /^https?:\/\//i.test(value), "Source links must be absolute URLs.")
    .transform((value) => (value ? value : null)),
  rights: z.enum(["owned", "licensed", "cc-by", "public-domain", "fair-dealing", "third-party", "unknown"]),
  rightsNote: optionalText(1000),
  eventDate: z
    .string()
    .trim()
    .optional()
    .transform((value) => (value && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : null)),
  isPublic: checkbox,
});

export const breakingFormSchema = z.object({
  id: uuidField,
  text: z.string().trim().min(5).max(240),
  articleId: uuidField,
  url: z
    .string()
    .trim()
    .max(2048)
    .refine((value) => value === "" || /^https?:\/\//i.test(value), "Enter an absolute URL.")
    .transform((value) => (value ? value : null)),
  priority: z.coerce.number().int().min(0).max(100).default(0),
  isActive: checkbox,
  startsAt: z
    .string()
    .trim()
    .optional()
    .transform((value) => (value ? new Date(value).toISOString() : new Date().toISOString())),
  endsAt: z
    .string()
    .trim()
    .optional()
    .transform((value) => (value ? new Date(value).toISOString() : null)),
});

export const settingsFormSchema = z.object({
  siteName: z.string().trim().min(2).max(120),
  tagline: z.string().trim().min(2).max(160),
  contactEmail: z
    .string()
    .trim()
    .max(254)
    .refine((value) => value === "" || z.string().email().safeParse(value).success, "Enter a valid email address."),
  civicUrl: z.string().url().max(2048),
  pollUrl: z.string().url().max(2048),
  pollResultsUrl: z.string().url().max(2048),
  pollMethodologyUrl: z.string().url().max(2048),
  pollContextNote: z.string().trim().max(1200),
  pollDataCheckedAt: z
    .string()
    .trim()
    .optional()
    .transform((value) => (value ? new Date(value).toISOString() : null)),
  breakingEnabled: checkbox,
  newsletterConsentVersion: z.string().trim().min(1).max(40),
  newsletterConsentText: z.string().trim().min(20).max(2000),
  newsletterDoubleOptIn: checkbox,
  defaultSeoDescription: z.string().trim().min(20).max(300),
  footerNote: z.string().trim().max(500),
  maintenanceMessage: optionalText(300),
});

export const loginSchema = z.object({
  email: z.string().trim().email().max(254),
  password: z.string().min(8).max(200),
});

export const newsletterSchema = z.object({
  email: z.string().trim().email("Enter a valid email address.").max(254),
  consent: z
    .union([z.literal("on"), z.literal("true"), z.boolean()])
    .transform((value) => value === "on" || value === "true" || value === true)
    .refine(Boolean, "Please confirm that you agree to receive updates."),
  source: z.string().trim().max(120).optional().default("website"),
  company: z.string().max(0, "Spam detected.").optional().default(""),
});

export const searchSchema = z.object({
  q: z.string().trim().max(120).optional().default(""),
  page: z.coerce.number().int().min(1).max(500).optional().default(1),
});

export const newsletterConsentVersion = "2026-12-01";

export function fieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".") || "form";
    if (!out[key]) out[key] = issue.message;
  }
  return out;
}
