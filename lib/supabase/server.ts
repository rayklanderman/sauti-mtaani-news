import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

import { serverEnv, supabaseConfigured } from "@/lib/env.server";

export async function createSupabaseServerClient() {
  if (!supabaseConfigured()) {
    throw new Error("Supabase is not configured.");
  }

  const cookieStore = await cookies();

  return createServerClient(serverEnv.supabaseUrl as string, serverEnv.supabaseAnonKey as string, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // Server Components cannot write cookies. Middleware refreshes the
          // session, so this is safe to ignore during rendering.
        }
      },
    },
  });
}
