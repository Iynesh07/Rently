import "server-only";
import { createClient as createSupabaseClient, type SupabaseClient } from "@supabase/supabase-js";
import { publicEnv, serverEnv } from "@/lib/env";

let admin: SupabaseClient | null = null;

/**
 * Service-role client. Bypasses RLS, so it must only be used on the server AFTER the caller
 * has been authenticated and authorised (see lib/auth.ts and lib/services/*).
 */
export function createAdminClient(): SupabaseClient {
  if (admin) return admin;
  admin = createSupabaseClient(publicEnv.supabaseUrl, serverEnv().supabaseServiceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return admin;
}
