import { getRepository } from "@/lib/data";
import { sitemapResponse } from "@/lib/discovery";

export const dynamic = "force-dynamic";

export async function GET() {
  return sitemapResponse(await getRepository(), false);
}
