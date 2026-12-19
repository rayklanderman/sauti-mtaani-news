import { mkdir, mkdtemp, rmdir, unlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { GET } from "@/app/media/[...path]/route";

const mocks = vi.hoisted(() => ({
  getMediaByPath: vi.fn(),
  getSessionUser: vi.fn(),
  createClient: vi.fn(),
  admin: vi.fn(),
  from: vi.fn(),
  download: vi.fn(),
  fetch: vi.fn(),
}));

vi.mock("@/lib/data", () => ({
  getRepository: () => Promise.resolve({ getMediaByPath: mocks.getMediaByPath }),
}));
vi.mock("@/lib/auth/session", () => ({ getSessionUser: mocks.getSessionUser }));
vi.mock("@/lib/supabase/server", () => ({ createSupabaseServerClient: mocks.createClient }));
vi.mock("@/lib/supabase/admin", () => ({ supabaseAdmin: mocks.admin }));

const id = "01234567-89ab-4cde-8fab-0123456789ab";
const original = id + "/original.jpg";
const hero = id + "/hero.webp";
const bytes = new Uint8Array([17, 23, 42]);
const staff = { id: "editor" };

function requestMedia(path: string) {
  return GET(new Request("http://localhost/media/" + path), {
    params: Promise.resolve({ path: path.split("/") }),
  });
}

describe("media route", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv("NEWS_DATA_SOURCE", "supabase");
    vi.stubEnv("SUPABASE_URL", "http://127.0.0.1:54321");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "fixture");
    vi.stubGlobal("fetch", mocks.fetch);
    mocks.fetch.mockRejectedValue(new Error("Unexpected public storage request"));
    mocks.getSessionUser.mockResolvedValue(null);
    mocks.getMediaByPath.mockImplementation(async (path: string) =>
      path === original || path === hero ? { isPublic: true } : null,
    );
    mocks.createClient.mockResolvedValue({ storage: { from: mocks.from } });
    mocks.from.mockReturnValue({ download: mocks.download });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("serves a published derivative anonymously from public storage", async () => {
    mocks.fetch.mockResolvedValue(new Response(bytes));
    const result = await requestMedia(hero);

    expect(result.status).toBe(200);
    expect(result.headers.get("cache-control")).toBe("public, max-age=31536000, immutable");
    expect(result.headers.get("content-type")).toBe("image/webp");
    expect(new Uint8Array(await result.arrayBuffer())).toEqual(bytes);
    expect(mocks.fetch).toHaveBeenCalledWith(
      "http://127.0.0.1:54321/storage/v1/object/public/news-media-public/" + hero,
      { cache: "no-store" },
    );
    expect(mocks.createClient).not.toHaveBeenCalled();
    expect(mocks.admin).not.toHaveBeenCalled();
  });

  it("does not retry a missing public derivative through private storage", async () => {
    mocks.fetch.mockResolvedValue(new Response(null, { status: 404 }));
    expect((await requestMedia(hero)).status).toBe(404);
    expect(mocks.fetch).toHaveBeenCalledTimes(1);
    expect(mocks.createClient).not.toHaveBeenCalled();
    expect(mocks.admin).not.toHaveBeenCalled();
  });

  it("denies an anonymous request for a published asset's original", async () => {
    expect((await requestMedia(original)).status).toBe(404);
    expect(mocks.createClient).not.toHaveBeenCalled();
    expect(mocks.fetch).not.toHaveBeenCalled();
    expect(mocks.admin).not.toHaveBeenCalled();
  });

  it("serves an allowed original with the user client and private caching", async () => {
    mocks.getSessionUser.mockResolvedValue(staff);
    mocks.download.mockResolvedValue({ data: new Blob([bytes]), error: null });

    const result = await requestMedia(original);
    expect(result.status).toBe(200);
    expect(result.headers.get("cache-control")).toBe("private, no-store, max-age=0");
    expect(new Uint8Array(await result.arrayBuffer())).toEqual(bytes);
    expect(mocks.from).toHaveBeenCalledWith("news-media-private");
    expect(mocks.download).toHaveBeenCalledWith(original);
    expect(mocks.fetch).not.toHaveBeenCalled();
    expect(mocks.admin).not.toHaveBeenCalled();
  });

  it("returns 404 on a private storage denial without a public or privileged retry", async () => {
    mocks.getSessionUser.mockResolvedValue({ id: "contributor" });
    mocks.download.mockResolvedValue({ data: null, error: { message: "Forbidden" } });

    expect((await requestMedia(original)).status).toBe(404);
    expect(mocks.download).toHaveBeenCalledTimes(1);
    expect(mocks.fetch).not.toHaveBeenCalled();
    expect(mocks.admin).not.toHaveBeenCalled();
  });

  it("rejects unknown and malformed paths without attempting a storage download", async () => {
    expect((await requestMedia(id + "/unregistered.jpg")).status).toBe(404);
    expect((await requestMedia("invalid/path")).status).toBe(404);
    expect(mocks.fetch).not.toHaveBeenCalled();
    expect(mocks.createClient).not.toHaveBeenCalled();
    expect(mocks.admin).not.toHaveBeenCalled();
  });

  it("serves a private filesystem draft without Supabase and blocks anonymous access", async () => {
    const root = await mkdtemp(join(tmpdir(), "news-media-route-"));
    const dir = join(root, id);
    const file = join(root, hero);
    await mkdir(dir);
    await writeFile(file, bytes);
    try {
      vi.stubEnv("NEWS_DATA_SOURCE", "filesystem");
      vi.stubEnv("NEWS_MEDIA_DIR", root);
      vi.stubEnv("SUPABASE_URL", "");
      vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
      vi.stubEnv("SUPABASE_ANON_KEY", "");
      vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "");
      vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "");
      mocks.getMediaByPath.mockResolvedValue({ isPublic: false });

      expect((await requestMedia(hero)).status).toBe(404);
      mocks.getSessionUser.mockResolvedValue(staff);

      const result = await requestMedia(hero);
      expect(result.status).toBe(200);
      expect(result.headers.get("cache-control")).toBe("private, no-store, max-age=0");
      expect(new Uint8Array(await result.arrayBuffer())).toEqual(bytes);
      expect((await requestMedia(original)).status).toBe(404);
      expect(mocks.createClient).not.toHaveBeenCalled();
      expect(mocks.fetch).not.toHaveBeenCalled();
    } finally {
      await unlink(file);
      await rmdir(dir);
      await rmdir(root);
    }
  });
});
