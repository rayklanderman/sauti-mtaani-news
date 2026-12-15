import { ResearchWorkspace } from "@/components/publishing/research-workspace";

// Research runs several provider calls inside one server action; give the
// route the maximum function budget so a slow search is not killed mid-job.
export const maxDuration = 300;

export default async function ResearchPage({
  searchParams,
}: {
  searchParams: Promise<{ session?: string; error?: string }>;
}) {
  const { session, error } = await searchParams;
  return <ResearchWorkspace sessionId={session} error={error} />;
}
