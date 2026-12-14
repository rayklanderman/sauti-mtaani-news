import { createHmac } from "node:crypto";

import { serverEnv } from "@/lib/env.server";

function secret(): string {
  return serverEnv.sessionSecret ?? "sauti-mtaani-news-preview-secret";
}

export function previewToken(articleId: string, updatedAt: string): string {
  return createHmac("sha256", secret()).update(`${articleId}.${updatedAt}`).digest("base64url").slice(0, 32);
}

export function verifyPreviewToken(articleId: string, updatedAt: string, token: string | undefined): boolean {
  if (!token) return false;
  const expected = previewToken(articleId, updatedAt);
  if (expected.length !== token.length) return false;
  let diff = 0;
  for (let index = 0; index < expected.length; index += 1) {
    diff |= expected.charCodeAt(index) ^ token.charCodeAt(index);
  }
  return diff === 0;
}
