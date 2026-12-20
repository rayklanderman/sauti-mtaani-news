import { getRepository } from "@/lib/data";
import { rssResponse } from "@/lib/discovery";

export const dynamic = "force-dynamic";

export async function GET() {
  return rssResponse(await getRepository());
}
