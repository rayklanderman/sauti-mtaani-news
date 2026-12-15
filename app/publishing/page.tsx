import { ResearchWorkspace } from "@/components/publishing/research-workspace";

export default async function PublishingPage({
  searchParams,
}: {
  searchParams: Promise<{ session?: string; error?: string }>;
}) {
  const { session, error } = await searchParams;
  return <ResearchWorkspace sessionId={session} error={error} />;
}
