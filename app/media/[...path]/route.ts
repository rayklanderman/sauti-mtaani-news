import { NextResponse } from "next/server";

import { getSessionUser } from "@/lib/auth/session";
import { getRepository } from "@/lib/data";
import { readMediaFile } from "@/lib/media/storage";

const PATH_PATTERN = /^[0-9a-f-]{36}\/[A-Za-z0-9._-]+$/;

export async function GET(_request: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const { path: segments } = await params;
  const storagePath = segments.join("/");

  if (!PATH_PATTERN.test(storagePath)) {
    return new NextResponse("Not found", { status: 404 });
  }

  const repo = await getRepository();
  const asset = await repo.getMediaByPath(storagePath);
  if (!asset) return new NextResponse("Not found", { status: 404 });

  const isOriginal = storagePath.includes("/original.");
  if (!asset.isPublic || isOriginal) {
    const user = await getSessionUser();
    if (!user) return new NextResponse("Not found", { status: 404 });
  }

  const file = await readMediaFile(storagePath);
  if (!file) return new NextResponse("Not found", { status: 404 });

  return new NextResponse(new Uint8Array(file.buffer), {
    headers: {
      "content-type": file.contentType,
      "content-length": String(file.buffer.length),
      "cache-control": asset.isPublic
        ? "public, max-age=31536000, immutable"
        : "private, no-store, max-age=0",
      "x-content-type-options": "nosniff",
      "content-disposition": "inline",
      "cross-origin-resource-policy": "same-origin",
    },
  });
}
