import { cache } from "react";
import { createClient } from "@supabase/supabase-js";

import { resolveDataSource, serverEnv, supabaseAdminConfigured } from "@/lib/env.server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";

import { filesystemRepository } from "./filesystem";
import { createSupabaseRepository } from "./supabase";
import type { NewsRepository } from "./types";

/**
 * Repository bound to the current request. In Supabase mode the client carries
 * the editor's session, so every write is still checked by Row Level Security
 * in addition to the server-side role guard.
 */
export const getRepository = cache(async (): Promise<NewsRepository> => {
  if (resolveDataSource() === "supabase") {
    const client = await createSupabaseServerClient();
    return createSupabaseRepository(client, supabaseAdminConfigured() ? supabaseAdmin() : undefined);
  }
  return filesystemRepository;
});

/** Used by maintenance scripts that run outside a request (no cookies). */
export function getScriptRepository(): NewsRepository {
  if (resolveDataSource() === "supabase") {
    if (!supabaseAdminConfigured()) {
      throw new Error("SUPABASE_SERVICE_ROLE_KEY is required to run maintenance scripts against Supabase.");
    }
    const admin = supabaseAdmin();
    return createSupabaseRepository(admin, admin);
  }
  return filesystemRepository;
}

export type { NewsRepository } from "./types";
export { resolveDataSource, serverEnv };
