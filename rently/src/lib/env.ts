import { z } from "zod";

const PublicEnv = z.object({
  supabaseUrl: z.string().url(),
  supabaseAnonKey: z.string().min(20),
  appUrl: z.string().url(),
});

export const publicEnv = PublicEnv.parse({
  supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL,
  supabaseAnonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  appUrl: process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000",
});

const ServerEnv = z.object({
  supabaseServiceRoleKey: z.string().min(20),
});

/** Server-only secrets. Calling this from client code fails because the variables are not exposed. */
export function serverEnv() {
  return ServerEnv.parse({ supabaseServiceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY });
}
