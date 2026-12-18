"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { prepareArticle } from "@/lib/ai/prepare";
import { researchWindow, supportedClaims } from "@/lib/ai/newsroom";
import { runResearch } from "@/lib/ai/research";
import { findSessionByArticle, getSession, updateSession, type ResearchSession } from "@/lib/ai/store";
import { requireActor } from "@/lib/auth/session";
import { getRepository } from "@/lib/data";
import type { Actor } from "@/lib/data/types";
import { publishArticleById, type PublishResult } from "@/lib/publishing";

function studioPath(sessionId?: string, error?: string): string {
  const query = new URLSearchParams();
  if (sessionId) query.set("session", sessionId);
  if (error) query.set("error", error);
  return "/publishing" + (query.size ? "?" + query.toString() : "");
}

async function prepareDrafts(actor: Actor, session: ResearchSession): Promise<string> {
  const report = session.report;
  if (!report) return studioPath(session.id);
  const drafts = [...(report.drafts ?? [])];
  if (drafts.length === 0 && session.articleId) {
    return "/publishing/articles/" + session.articleId;
  }
  const selected = report.stories.flatMap((story, storyIndex) => (
    story.coverage.status === "already-covered" || supportedClaims(story).length === 0
      || drafts.some((draft) => draft.storyIndex === storyIndex)
      ? [] : [{ story, storyIndex }]
  ));
  if (!selected.length && !drafts.length) {
    return studioPath(session.id, "The research found no new story with enough retrieved evidence to draft.");
  }

  if (selected.length) await updateSession(session.id, { status: "preparing-article", error: null });
  let failed = 0;
  for (let offset = 0; offset < selected.length; offset += 2) {
    const batch = selected.slice(offset, offset + 2);
    const results = await Promise.allSettled(batch.map(({ story }) => prepareArticle(actor, session, story)));
    for (const [index, result] of results.entries()) {
      if (result.status === "rejected") {
        failed += 1;
        continue;
      }
      drafts.push({ articleId: result.value, storyIndex: batch[index]!.storyIndex });
    }
    await updateSession(session.id, { articleId: drafts[0]?.articleId, report: { ...report, drafts } });
  }

  if (selected.length) await updateSession(session.id, { status: drafts.length ? "awaiting-approval" : "awaiting-selection" });
  revalidatePath("/publishing/articles");
  if (failed) {
    const detail = failed === 1 ? "One draft could not be prepared." : failed + " drafts could not be prepared.";
    return studioPath(session.id, detail + " Retry preparation to continue from this research.");
  }
  return drafts.length === 1 ? "/publishing/articles/" + drafts[0]!.articleId : studioPath(session.id);
}

export async function startResearchAction(formData: FormData) {
  const actor = await requireActor();
  const instruction = String(formData.get("instruction") ?? "").trim();
  if (instruction.length < 3 || instruction.length > 1600) {
    redirect(studioPath(undefined, "Enter a news topic or a prompt of up to 1,600 characters."));
  }

  let session: ResearchSession | undefined;
  let destination: string;
  try {
    session = await runResearch(actor, instruction, researchWindow(instruction), "standard");
    destination = await prepareDrafts(actor, session);
  } catch (error) {
    destination = studioPath(session?.id, error instanceof Error ? error.message : "The Studio could not prepare a draft.");
  }
  redirect(destination);
}

export async function prepareStoriesAction(formData: FormData) {
  const actor = await requireActor();
  const sessionId = String(formData.get("sessionId") ?? "");
  let destination: string;
  try {
    const session = await getSession(sessionId);
    if (!session?.report) throw new Error("That research is unavailable.");
    destination = await prepareDrafts(actor, session);
  } catch (error) {
    destination = studioPath(sessionId, error instanceof Error ? error.message : "The Studio could not prepare a draft.");
  }
  redirect(destination);
}

export async function publishApprovedAction(formData: FormData) {
  const actor = await requireActor();
  const articleId = String(formData.get("articleId") ?? "");
  const revision = String(formData.get("revision") ?? "");
  const page = "/publishing/articles/" + encodeURIComponent(articleId);
  let result: PublishResult;
  try {
    if (!/^[a-f0-9]{64}$/.test(revision)) throw new Error("Open the article preview before approving it.");
    result = await publishArticleById(articleId, actor, { expectedApprovalHash: revision });
  } catch (error) {
    redirect(page + "?error=" + encodeURIComponent(error instanceof Error ? error.message : "Publication failed."));
  }

  const session = await findSessionByArticle(articleId).catch(() => null);
  if (session) {
    const repo = await getRepository();
    const ids = session.report?.drafts?.map((draft) => draft.articleId) ?? [articleId];
    const published = await Promise.all(ids.map(async (id) => (
      id === articleId || (await repo.getArticleById(id))?.status === "published"
    ))).catch(() => []);
    if (published.length && published.every(Boolean)) {
      await updateSession(session.id, { status: "published" }).catch(() => undefined);
    }
  }

  revalidatePath("/publishing/articles");
  redirect(page + "?published=1&verified=" + (result.verified ? "1" : "0"));
}
