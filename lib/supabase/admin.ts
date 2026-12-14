import { createClient, type SupabaseClient } from "@supabase/supabase-js";

import { serverEnv, supabaseAdminConfigured } from "@/lib/env.server";

let cached: SupabaseClient | null = null;

/**
 * Service-role client. Only import this from server actions, route handlers and
 * scripts. It must never be referenced by a Client Component.
 */
export function supabaseAdmin(): SupabaseClient {
  if (!supabaseAdminConfigured()) {
    throw new Error("SUPABASE_SERVICE_ROLE_KEY is required for this operation.");
  }
  if (!cached) {
    cached = createClient(serverEnv.supabaseUrl as string, serverEnv.supabaseServiceRoleKey as string, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return cached;
}
