import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { readMediaFile } from "@/lib/media/storage";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { SupabaseClient } from "@supabase/supabase-js";

vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: vi.fn(),
}));

vi.mock("@/lib/env.server", () => ({
  resolveDataSource: () => "supabase",
  supabaseConfigured: () => true,
  serverEnv: {
    supabaseUrl: "https://test.supabase.co",
  },
  supabaseAdminConfigured: () => true,
}));

vi.mock("@/lib/supabase/admin", () => ({
  supabaseAdmin: vi.fn(),
}));

type SupabaseStorage = {
  from: (bucket: string) => { download: ReturnType<typeof vi.fn> };
};

type MockClient = {
  storage: SupabaseStorage;
};

describe("media storage - access control", () => {
  const mockDownload = vi.fn();
  const mockStorage: SupabaseStorage = {
    from: vi.fn(() => ({ download: mockDownload })),
  };
  const mockClient: MockClient = { storage: mockStorage };

  beforeEach(() => {
    vi.mocked(createSupabaseServerClient).mockResolvedValue(mockClient as unknown as SupabaseClient);
    mockDownload.mockReset();
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(null, { status: 404 })));
  });

  afterEach(() => vi.unstubAllGlobals());

  it("returns public file from public bucket without user client", async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      arrayBuffer: () => Promise.resolve(new ArrayBuffer(100)),
    });
    vi.stubGlobal("fetch", mockFetch);

    mockDownload.mockResolvedValue({ data: null, error: { message: "Not found" } });

    const result = await readMediaFile("public/test.jpg");

    expect(result).not.toBeNull();
    expect(mockFetch).toHaveBeenCalled();
  });

  it("uses user client for private files and returns file when authorized", async () => {
    const fileData = new Uint8Array([1, 2, 3, 4]);
    mockDownload.mockResolvedValue({
      data: { arrayBuffer: () => Promise.resolve(fileData.buffer) },
      error: null,
    });

    const result = await readMediaFile("uuid/original.jpg", mockClient as unknown as SupabaseClient);

    expect(result).not.toBeNull();
    expect(result?.buffer).toEqual(Buffer.from(fileData));
    expect(mockStorage.from).toHaveBeenCalledWith("news-media-private");
    expect(mockDownload).toHaveBeenCalledWith("uuid/original.jpg");
  });

  it("returns null for private files when user client download fails (RLS deny)", async () => {
    mockDownload.mockResolvedValue({ data: null, error: { message: "Row Level Security policy violation" } });

    const result = await readMediaFile("uuid/original.jpg", mockClient as unknown as SupabaseClient);

    expect(result).toBeNull();
  });

  it("returns null for private files when no user client provided", async () => {
    const result = await readMediaFile("uuid/original.jpg", undefined);

    expect(result).toBeNull();
    expect(mockStorage.from).not.toHaveBeenCalled();
  });

  it("never uses service role for private files", async () => {
    const { supabaseAdmin } = await import("@/lib/supabase/admin");
    mockDownload.mockResolvedValue({ data: null, error: { message: "Not found" } });

    await readMediaFile("uuid/original.jpg", mockClient as unknown as SupabaseClient);

    expect(supabaseAdmin).not.toHaveBeenCalled();
  });

  it("returns storage-approved bytes for a second original", async () => {
    const fileData = new Uint8Array([1, 2, 3, 4]);
    mockDownload.mockResolvedValue({
      data: { arrayBuffer: () => Promise.resolve(fileData.buffer) },
      error: null,
    });

    const result = await readMediaFile("some-other-uuid/original.jpg", mockClient as unknown as SupabaseClient);

    expect(result).not.toBeNull();
    expect(result?.buffer).toEqual(Buffer.from(fileData));
    expect(mockStorage.from).toHaveBeenCalledWith("news-media-private");
    expect(mockDownload).toHaveBeenCalledWith("some-other-uuid/original.jpg");
  });

  it("returns storage-approved bytes for an admin-owned original", async () => {
    const fileData = new Uint8Array([9, 9, 9]);
    mockDownload.mockResolvedValue({
      data: { arrayBuffer: () => Promise.resolve(fileData.buffer) },
      error: null,
    });

    const result = await readMediaFile("admin-owned/original.jpg", mockClient as unknown as SupabaseClient);

    expect(result).not.toBeNull();
    expect(result?.buffer).toEqual(Buffer.from(fileData));
    expect(mockStorage.from).toHaveBeenCalledWith("news-media-private");
    expect(mockDownload).toHaveBeenCalledWith("admin-owned/original.jpg");
  });
});