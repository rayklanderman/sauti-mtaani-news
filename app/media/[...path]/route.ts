import { NextResponse } from "next/server";

import { getSessionUser } from "@/lib/auth/session";
import { resolveDataSource } from "@/lib/env.server";
import { getRepository } from "@/lib/data";
import { DERIVATIVES } from "@/lib/media/promotion-policy";
import { mediaCacheControl } from "@/lib/media/cache";
import { readMediaFile } from "@/lib/media/storage";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const PATH_PATTERN = /^[0-9a-f-]{36}\/[A-Za-z0-9._-]+$/;

function isPublicDerivative(asset: { isPublic: boolean }, storagePath: string): boolean {
  const isOriginal = storagePath.includes("/original.");
  return asset.isPublic && !isOriginal;
}

export async function GET(_request: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const { path: segments } = await params;
  const storagePath = segments.join("/");

  if (!PATH_PATTERN.test(storagePath)) {
    return new NextResponse("Not found", { status: 404 });
  }

  const repo = await getRepository();
  const asset = await repo.getMediaByPath(storagePath);
  if (!asset) return new NextResponse("Not found", { status: 404 });

  const publicDerivative = isPublicDerivative(asset, storagePath);

  if (!publicDerivative) {
    const user = await getSessionUser();
    if (!user) return new NextResponse("Not found", { status: 404 });
  }

  const scheduledDerivative = publicDerivative && asset.servePrivateDerivatives && Object.entries(DERIVATIVES).some(
    ([key, filename]) => storagePath === asset.id + "/" + filename && asset.variants[key as keyof typeof asset.variants]?.path === storagePath,
  );
  let userClient: Awaited<ReturnType<typeof createSupabaseServerClient>> | undefined;
  if ((!publicDerivative || scheduledDerivative) && resolveDataSource() === "supabase") {
    userClient = await createSupabaseServerClient();
  }

  const file = await readMediaFile(storagePath, userClient);
  if (!file) return new NextResponse("Not found", { status: 404 });

  return new NextResponse(new Uint8Array(file.buffer), {
    headers: {
      "content-type": file.contentType,
      "content-length": String(file.buffer.byteLength),
      "cache-control": scheduledDerivative ? "public, max-age=0, must-revalidate" : mediaCacheControl(asset.isPublic, storagePath.includes("/original.")),
      "x-content-type-options": "nosniff",
      "content-disposition": "inline",
      "cross-origin-resource-policy": "same-origin",
    },
  });
}
