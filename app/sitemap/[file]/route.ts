import { getRepository } from "@/lib/data";
import { sitemapResponse } from "@/lib/discovery";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params;
  return sitemapResponse(await getRepository(), false, file);
}
