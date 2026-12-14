"use server";

import { headers } from "next/headers";

import { getRepository } from "@/lib/data";
import { sendEmail } from "@/lib/email";
import { hashIp } from "@/lib/auth/session";
import { clientIp, rateLimit } from "@/lib/security/rate-limit";
import { siteUrl } from "@/lib/site";
import { fieldErrors, newsletterSchema } from "@/lib/validation/schemas";

export interface NewsletterState {
  status: "idle" | "success" | "error";
  message?: string;
  fieldErrors?: Record<string, string>;
  devConfirmUrl?: string;
}

export async function subscribeAction(_prev: NewsletterState, formData: FormData): Promise<NewsletterState> {
  const headerList = await headers();
  const ip = clientIp(headerList);
  const limit = rateLimit(`newsletter:${ip ?? "unknown"}`, 5, 60 * 60 * 1000);
  if (!limit.ok) {
    return {
      status: "error",
      message: "Too many subscription attempts. Please try again later.",
    };
  }

  const parsed = newsletterSchema.safeParse({
    email: formData.get("email"),
    consent: formData.get("consent") ?? false,
    source: formData.get("source") ?? "website",
    company: formData.get("company") ?? "",
  });

  if (!parsed.success) {
    return { status: "error", fieldErrors: fieldErrors(parsed.error) };
  }

  const repo = await getRepository();
  const settings = await repo.getSettings();

  try {
    const { confirmToken } = await repo.createSubscriber({
      email: parsed.data.email,
      consentVersion: settings.newsletterConsentVersion,
      source: parsed.data.source,
      ipHash: hashIp(ip),
      userAgent: headerList.get("user-agent")?.slice(0, 400) ?? null,
    });

    const confirmUrl = `${siteUrl()}/newsletter/confirm?token=${encodeURIComponent(confirmToken)}`;
    const result = await sendEmail({
      to: parsed.data.email,
      subject: "Confirm your subscription to Sauti Mtaani News",
      text: [
        "Thank you for signing up for updates from Sauti Mtaani News.",
        "",
        "Please confirm your subscription by opening this link:",
        confirmUrl,
        "",
        "If you did not request this, you can ignore this email and no subscription will be created.",
        "",
        `Consent version: ${settings.newsletterConsentVersion}`,
      ].join("\n"),
      html: `
        <div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;color:#14171c">
          <div style="background:#0a2342;padding:24px;color:#f5f0e8">
            <p style="margin:0;font-family:Georgia,serif;font-size:22px">Sauti Mtaani News</p>
            <p style="margin:6px 0 0;font-size:11px;letter-spacing:.16em;text-transform:uppercase;color:#ea580c">Governance · Development · Community</p>
          </div>
          <div style="padding:24px;border:1px solid #dcd6ca;border-top:0">
            <p>Thank you for signing up for occasional updates from Sauti Mtaani News.</p>
            <p>Please confirm your subscription:</p>
            <p><a href="${confirmUrl}" style="display:inline-block;background:#ea580c;color:#fff;padding:12px 18px;text-decoration:none;font-weight:bold">Confirm subscription</a></p>
            <p style="font-size:13px;color:#58616f">If you did not request this, ignore this email and no subscription will be created.</p>
            <p style="font-size:12px;color:#737c89">Consent version ${settings.newsletterConsentVersion}. You can unsubscribe at any time.</p>
          </div>
        </div>`,
    });

    return {
      status: "success",
      message: "Almost there. Check your inbox for a confirmation link. If it does not arrive, check your spam folder.",
      ...(!result.delivered && process.env.NODE_ENV !== "production" ? { devConfirmUrl: confirmUrl } : {}),
    };
  } catch (error) {
    console.error("[newsletter] subscribe failed", error);
    return {
      status: "error",
      message: "We could not complete your subscription. Please try again shortly.",
    };
  }
}
