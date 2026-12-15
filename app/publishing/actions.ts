"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { requireActor } from "@/lib/auth/session";
import { getRepository } from "@/lib/data";
import { BLOCKING_CLAIM_STATES, approvalHash, headlineSimilarity } from "@/lib/ai/editorial";
import { prepareArticle } from "@/lib/ai/prepare";
import { runResearch } from "@/lib/ai/research";
import { findSessionByArticle, getSession, updateSession } from "@/lib/ai/store";
import { publishArticleById } from "@/lib/publishing";

function backToResearch(sessionId: string, extra = ""): never {
  redirect(`/publishing/research?session=${sessionId}${extra}`);
}

export async function startResearchAction(formData: FormData) {
  const actor = await requireActor();
  const instruction = String(formData.get("instruction") ?? "").trim();
  const days = Math.min(90, Math.max(1, Number(formData.get("days") ?? 7) || 7));
  const depth = String(formData.get("depth") ?? "standard");
  if (instruction.length < 10) redirect(`/publishing/research?error=${encodeURIComponent("Describe the research you need (at least a short sentence).")}`);
  try {
    const session = await runResearch(actor, instruction, days, depth);
    backToResearch(session.id);
  } catch (error) {
    redirect(`/publishing/research?error=${encodeURIComponent(error instanceof Error ? error.message : "Research failed.")}`);
  }
}

export async function followUpResearchAction(formData: FormData) {
  const actor = await requireActor();
  const previousId = String(formData.get("sessionId") ?? "");
  const followUp = String(formData.get("instruction") ?? "").trim();
  if (!previousId || followUp.length < 4) redirect(`/publishing/research?error=${encodeURIComponent("Write a short follow-up instruction.")}`);
  const previous = await getSession(previousId).catch(() => null);
  const context = previous?.report
    ? `\n\nContext from earlier research (session ${previousId}):\n${previous.report.stories.map((s) => `- ${s.headline} (${s.sourceUrls.join(", ")})`).join("\n")}\nSources:\n${previous.report.sources.map((s) => s.url).join("\n")}`
    : "";
  try {
    const session = await runResearch(
      actor,
      `${previous?.instruction ?? "Follow-up research"}\n\nFollow-up instruction: ${followUp}${context}`,
      previous?.options.days ?? 7,
      previous?.options.depth ?? "standard",
    );
    backToResearch(session.id);
  } catch (error) {
    redirect(`/publishing/research?session=${previousId}&error=${encodeURIComponent(error instanceof Error ? error.message : "Follow-up research failed.")}`);
  }
}

export async function prepareStoriesAction(formData: FormData) {
  const actor = await requireActor();
  const sessionId = String(formData.get("sessionId") ?? "");
  const indexes = formData.getAll("storyIndex").map(String).filter(Boolean);
  const session = await getSession(sessionId).catch(() => null);
  if (!session?.report) redirect(`/publishing/research?error=${encodeURIComponent("That research session is no longer available.")}`);
  const prepared: string[] = [];
  try {
    for (const index of indexes) {
      const story = session.report.stories[Number(index)];
      if (!story) continue;
      if (story.coverage.status === "already-covered") continue;
      prepared.push(await prepareArticle(actor, session, story));
    }
  } catch (error) {
    redirect(`/publishing/research?session=${sessionId}&error=${encodeURIComponent(error instanceof Error ? error.message : "Article preparation failed.")}`);
  }
  if (!prepared.length) {
    redirect(`/publishing/research?session=${sessionId}&error=${encodeURIComponent("Select at least one story that is not already covered.")}`);
  }
  redirect(`/publishing/articles/${prepared[0]}?prepared=${prepared.length}`);
}

export async function rejectStoryAction(formData: FormData) {
  await requireActor();
  const sessionId = String(formData.get("sessionId") ?? "");
  const index = Number(formData.get("storyIndex") ?? -1);
  const session = await getSession(sessionId).catch(() => null);
  if (session?.report && index >= 0) {
    const stories = session.report.stories.filter((_, i) => i !== index);
    await updateSession(sessionId, { report: { ...session.report, stories } });
  }
  backToResearch(sessionId);
}

export async function approveRevisionAction(formData: FormData) {
  const actor = await requireActor();
  if (!["admin", "editor"].includes(actor.role)) {
    redirect(`/publishing/articles/${String(formData.get("articleId"))}?error=${encodeURIComponent("Only editors and administrators can approve articles for publication.")}`);
  }
  const articleId = String(formData.get("articleId") ?? "");
  const repo = await getRepository();
  const article = await repo.getArticleById(articleId);
  if (!article) redirect(`/publishing/articles?error=${encodeURIComponent("That article no longer exists.")}`);
  const hash = approvalHash(article, await repo.listArticleTagIds(articleId));
  const session = await findSessionByArticle(articleId).catch(() => null);
  if (session) {
    await updateSession(session.id, { approvalHash: hash, approvedRevisionNote: `Approved by ${actor.email} at ${new Date().toISOString()}` });
  }
  await repo.logAudit({
    actorId: actor.id, actorEmail: actor.email, action: "publishing.revision_approved",
    entityType: "article", entityId: articleId,
    summary: "Editor approved this exact article revision for publication",
    metadata: { approvalHash: hash.slice(0, 12), sessionId: session?.id ?? null },
  });
  revalidatePath(`/publishing/articles/${articleId}`);
  redirect(`/publishing/articles/${articleId}?approved=1`);
}

export async function publishApprovedAction(formData: FormData) {
  const actor = await requireActor();
  const articleId = String(formData.get("articleId") ?? "");
  const repo = await getRepository();
  const article = await repo.getArticleById(articleId).catch(() => null);
  const session = await findSessionByArticle(articleId).catch(() => null);
  try {
    if (!["admin", "editor"].includes(actor.role)) throw new Error("Only editors and administrators can publish.");
    if (!article) throw new Error("That article no longer exists.");
    if (!session?.approvalHash) throw new Error("This revision has not been approved. Use “Approve this revision” first, then publish.");
    if (session.report) {
      const story = session.report.stories.reduce(
        (best, s) => (headlineSimilarity(s.headline, article.headline) > (best ? headlineSimilarity(best.headline, article.headline) : -1) ? s : best),
        session.report.stories[0],
      );
      const blocked = story?.claims.filter((c) => BLOCKING_CLAIM_STATES.includes(c.status as never)) ?? [];
      if (blocked.length) {
        throw new Error(`Publication is blocked: unverified or conflicting claims remain (${blocked.map((c) => c.status).join(", ")}). Edit the article or gather stronger evidence first.`);
      }
    }
    const result = await publishArticleById(articleId, actor, { expectedApprovalHash: session.approvalHash });
    await updateSession(session.id, { status: "published" }).catch(() => undefined);
    redirect(`/publishing/articles/${articleId}?published=1&url=${encodeURIComponent(result.url)}&verified=${result.verified ? "1" : "0"}`);
  } catch (error) {
    redirect(`/publishing/articles/${articleId}?error=${encodeURIComponent(error instanceof Error ? error.message : "Publication failed.")}`);
  }
}

export async function submitForReviewAction(formData: FormData) {
  const actor = await requireActor();
  const articleId = String(formData.get("articleId") ?? "");
  const repo = await getRepository();
  await repo.setArticleStatus(articleId, "review", actor, { note: "Submitted for review from the Publishing Studio" });
  redirect(`/publishing/articles/${articleId}?review=1`);
}
