import { mkdir, readFile, writeFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { join } from "node:path";

import { resolveDataSource, serverEnv } from "@/lib/env.server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { Actor } from "@/lib/data/types";
import type { AiSelection, SearchHit } from "./providers";
import type { SubmittedSource } from "./source-first";

export type ResearchStatus =
  | "queued" | "searching" | "retrieving-sources" | "verifying-claims"
  | "checking-coverage" | "discovering-photographs" | "preparing-report"
  | "awaiting-selection" | "preparing-article" | "awaiting-approval"
  | "publishing" | "published" | "failed" | "cancelled";

export interface Claim {
  text: string;
  status: string;
  sourceUrls: string[];
}

export interface ImageCandidate {
  kind: "web" | "library";
  fromSubmittedSource?: boolean;
  imageUrl: string | null;
  pageUrl: string | null;
  title: string | null;
  mediaId: string | null;
  rights: string;
  rightsNote: string | null;
  width: number | null;
  height: number | null;
  credit?: string | null;
  caption?: string | null;
  altText?: string | null;
}

export interface ProposedStory {
  id?: string;
  headline: string;
  summary: string;
  eventDate: string | null;
  publicInterest: string;
  categorySlug: string | null;
  secondaryCategorySlugs?: string[];
  claims: Claim[];
  sourceUrls: string[];
  questions: string[];
  contradictions: string[];
  coverage: { status: string; articleId: string | null; slug: string | null; similarity: number };
  images: ImageCandidate[];
  selected?: boolean;
}

export interface ResearchReport {
  instruction: string;
  retrievedAt: string;
  model: string;
  provider: string;
  sources: { url: string; title: string; publishedAt: string | null; retrieved?: boolean }[];
  drafts?: { articleId: string; storyIndex: number; storyId?: string }[];
  submitted?: SubmittedSource[];
  evidence?: SearchHit[];
  stories: ProposedStory[];
  notes: string[];
}

export interface ResearchSession {
  id: string;
  createdBy: string | null;
  creatorRole: string | null;
  instruction: string;
  options: { days: number; depth: string; selection?: AiSelection };
  status: ResearchStatus;
  report: ResearchReport | null;
  articleId: string | null;
  approvalHash: string | null;
  approvedRevisionNote: string | null;
  error: string | null;
  usage: { searches: number; sources: number; images: number; tokens: number };
  createdAt: string;
  updatedAt: string;
}

interface SessionRow {
  id: string; created_by: string | null; creator_role: string | null;
  instruction: string; options: ResearchSession["options"]; status: string;
  report: ResearchReport | null; article_id: string | null; approval_hash: string | null;
  approved_revision_note: string | null; error: string | null;
  usage: ResearchSession["usage"]; created_at: string; updated_at: string;
}

function mapRow(row: SessionRow): ResearchSession {
  return {
    id: row.id, createdBy: row.created_by, creatorRole: row.creator_role,
    instruction: row.instruction, options: row.options, status: row.status as ResearchStatus,
    report: row.report, articleId: row.article_id, approvalHash: row.approval_hash,
    approvedRevisionNote: row.approved_revision_note, error: row.error,
    usage: row.usage ?? { searches: 0, sources: 0, images: 0, tokens: 0 },
    createdAt: row.created_at, updatedAt: row.updated_at,
  };
}

function filePath(): string {
  return join(serverEnv.dataDir, "publishing-sessions.json");
}

async function readFileSessions(): Promise<ResearchSession[]> {
  try {
    return JSON.parse(await readFile(filePath(), "utf8")) as ResearchSession[];
  } catch {
    return [];
  }
}

async function writeFileSessions(sessions: ResearchSession[]): Promise<void> {
  await mkdir(serverEnv.dataDir, { recursive: true });
  await writeFile(filePath(), JSON.stringify(sessions, null, 2), "utf8");
}

const MIGRATION_HINT = "Publishing Studio tables are not installed yet. Apply migration 0007_publishing_studio.sql (requires explicit approval) and redeploy.";

export async function createSession(actor: Actor, instruction: string, options: ResearchSession["options"]): Promise<ResearchSession> {
  const session: ResearchSession = {
    id: randomUUID(), createdBy: actor.id, creatorRole: actor.role, instruction, options,
    status: "queued", report: null, articleId: null, approvalHash: null,
    approvedRevisionNote: null, error: null,
    usage: { searches: 0, sources: 0, images: 0, tokens: 0 },
    createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
  };
  if (resolveDataSource() === "filesystem") {
    const all = await readFileSessions();
    all.unshift(session);
    await writeFileSessions(all.slice(0, 100));
    return session;
  }
  const client = await createSupabaseServerClient();
  const { error } = await client.from("news_research_sessions").insert({
    id: session.id, created_by: actor.id, creator_role: actor.role, instruction,
    options, status: session.status, usage: session.usage,
  });
  if (error) throw new Error(`${MIGRATION_HINT} (${error.message})`);
  return session;
}

export async function updateSession(id: string, patch: Partial<ResearchSession>): Promise<void> {
  if (resolveDataSource() === "filesystem") {
    const all = await readFileSessions();
    const index = all.findIndex((entry) => entry.id === id);
    const current = index >= 0 ? all[index] : undefined;
    if (!current) return;
    all[index] = { ...current, ...patch, id: current.id, createdAt: current.createdAt, updatedAt: new Date().toISOString() };
    await writeFileSessions(all);
    return;
  }
  const client = await createSupabaseServerClient();
  const row: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (patch.status !== undefined) row.status = patch.status;
  if (patch.report !== undefined) row.report = patch.report;
  if (patch.articleId !== undefined) row.article_id = patch.articleId;
  if (patch.approvalHash !== undefined) row.approval_hash = patch.approvalHash;
  if (patch.approvedRevisionNote !== undefined) row.approved_revision_note = patch.approvedRevisionNote;
  if (patch.error !== undefined) row.error = patch.error;
  if (patch.usage !== undefined) row.usage = patch.usage;
  if (patch.instruction !== undefined) row.instruction = patch.instruction;
  const { error } = await client.from("news_research_sessions").update(row).eq("id", id);
  if (error) throw new Error(error.message);
}

export async function getSession(id: string): Promise<ResearchSession | null> {
  if (resolveDataSource() === "filesystem") {
    return (await readFileSessions()).find((entry) => entry.id === id) ?? null;
  }
  const client = await createSupabaseServerClient();
  const { data, error } = await client.from("news_research_sessions").select("*").eq("id", id).maybeSingle();
  if (error) throw new Error(`${MIGRATION_HINT} (${error.message})`);
  return data ? mapRow(data as SessionRow) : null;
}

export async function listSessions(limit = 20): Promise<ResearchSession[]> {
  if (resolveDataSource() === "filesystem") {
    return (await readFileSessions()).slice(0, limit);
  }
  const client = await createSupabaseServerClient();
  const { data, error } = await client.from("news_research_sessions").select("*").order("created_at", { ascending: false }).limit(limit);
  if (error) throw new Error(`${MIGRATION_HINT} (${error.message})`);
  return ((data ?? []) as SessionRow[]).map(mapRow);
}

export async function findSessionByArticle(articleId: string): Promise<ResearchSession | null> {
  if (resolveDataSource() === "filesystem") {
    return (await readFileSessions()).find((entry) => entry.articleId === articleId
      || entry.report?.drafts?.some((draft) => draft.articleId === articleId)) ?? null;
  }
  const client = await createSupabaseServerClient();
  const { data } = await client.from("news_research_sessions").select("*").eq("article_id", articleId).order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (data) return mapRow(data as SessionRow);
  const { data: batch } = await client.from("news_research_sessions").select("*")
    .contains("report", { drafts: [{ articleId }] }).order("created_at", { ascending: false }).limit(1).maybeSingle();
  return batch ? mapRow(batch as SessionRow) : null;
}

export async function recordUsage(actorId: string | null, usage: ResearchSession["usage"]): Promise<void> {
  if (resolveDataSource() !== "supabase") return;
  const client = await createSupabaseServerClient();
  await client.from("news_ai_usage").insert({
    day: new Date().toISOString().slice(0, 10), actor_id: actorId, ...usage,
  });
}

export async function todayTokens(): Promise<number> {
  if (resolveDataSource() !== "supabase") return 0;
  const client = await createSupabaseServerClient();
  const { data } = await client.from("news_ai_usage").select("tokens").eq("day", new Date().toISOString().slice(0, 10));
  return (data ?? []).reduce((sum: number, row: { tokens: number }) => sum + (row.tokens ?? 0), 0);
}

const ACTIVE_BLOCKING_STATUSES: ResearchStatus[] = [
  "queued", "searching", "retrieving-sources", "verifying-claims",
  "checking-coverage", "discovering-photographs", "preparing-report",
  "preparing-article", "publishing",
];

// A serverless function can be killed mid-job (timeout), leaving the session
// stuck in an active status forever. Treat anything not updated for 5 minutes
// as abandoned so it stops blocking new research.
const STALE_JOB_MS = 5 * 60_000;

export async function expireStaleSessions(): Promise<void> {
  const cutoff = Date.now() - STALE_JOB_MS;
  const sessions = await listSessions(20).catch(() => []);
  await Promise.all(
    sessions
      .filter((s) => ACTIVE_BLOCKING_STATUSES.includes(s.status) && Date.parse(s.updatedAt) < cutoff)
      .map((s) => updateSession(s.id, { status: "failed", error: "Research timed out before it finished. Please try again." }).catch(() => undefined)),
  );
}

export async function activeJobCount(): Promise<number> {
  const cutoff = Date.now() - STALE_JOB_MS;
  const sessions = await listSessions(20).catch(() => []);
  return sessions.filter((s) => ACTIVE_BLOCKING_STATUSES.includes(s.status) && Date.parse(s.updatedAt) >= cutoff).length;
}
