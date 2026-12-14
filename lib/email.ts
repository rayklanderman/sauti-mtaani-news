interface EmailInput {
  to: string;
  subject: string;
  html: string;
  text: string;
  replyTo?: string;
}

export interface EmailResult {
  delivered: boolean;
  reason?: string;
}

/**
 * Provider-agnostic transactional email. Resend is used when configured; in
 * development the message is logged so the confirmation link remains testable.
 */
export async function sendEmail({ to, subject, html, text, replyTo }: EmailInput): Promise<EmailResult> {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.NEWSLETTER_FROM_EMAIL ?? "Sauti Mtaani News <onboarding@resend.dev>";

  if (!apiKey) {
    console.info(`[newsletter] ${subject} -> ${to}\n${text}`);
    return { delivered: false, reason: "RESEND_API_KEY is not configured" };
  }

  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        authorization: `Bearer ${apiKey}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        from,
        to,
        subject,
        html,
        text,
        reply_to: replyTo,
      }),
    });

    if (!response.ok) {
      const detail = await response.text().catch(() => "");
      console.error("[newsletter] provider rejected message", response.status, detail.slice(0, 300));
      return { delivered: false, reason: `Provider error ${response.status}` };
    }
    return { delivered: true };
  } catch (error) {
    console.error("[newsletter] delivery failed", error);
    return { delivered: false, reason: "Network error" };
  }
}
