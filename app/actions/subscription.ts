"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { getRepository } from "@/lib/data";
import { clientIp, rateLimit } from "@/lib/security/rate-limit";

export async function subscriptionAction(formData: FormData): Promise<void> {
  const token = String(formData.get("token") ?? "").trim();
  const intent = String(formData.get("intent") ?? "confirm");
  const kind = intent === "unsubscribe" ? "unsubscribe" : "confirm";

  if (!token || token.length < 20 || token.length > 200) {
    redirect(`/newsletter/${kind}?status=invalid`);
  }

  const ip = clientIp(await headers());
  const limit = rateLimit(`subscription:${ip ?? "unknown"}`, 20, 60 * 60 * 1000);
  if (!limit.ok) redirect(`/newsletter/${kind}?status=rate`);

  const repo = await getRepository();

  if (kind === "unsubscribe") {
    const ok = await repo.unsubscribeSubscriber(token);
    redirect(`/newsletter/unsubscribe?status=${ok ? "done" : "invalid"}`);
  }

  const outcome = await repo.confirmSubscriber(token);
  redirect(`/newsletter/confirm?status=${outcome === "confirmed" ? "done" : outcome}`);
}

export { subscriptionAction as confirmAction };
