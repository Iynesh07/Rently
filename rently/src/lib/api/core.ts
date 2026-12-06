import "server-only";
import { NextResponse, type NextRequest } from "next/server";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { ZodError } from "zod";
import { publicEnv } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Viewer } from "@/lib/auth";

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly code = "error",
  ) {
    super(message);
  }
}

export interface ApiCtx {
  req: NextRequest;
  params: Record<string, string>;
  query: URLSearchParams;
  body: Record<string, unknown>;
  token: string | null;
  viewer: Viewer | null;
}

export function requireUser(ctx: ApiCtx): Viewer {
  if (!ctx.viewer) throw new ApiError(401, "Sign in to continue.", "unauthenticated");
  return ctx.viewer;
}

/** Anonymous Supabase client (no persisted session) for auth calls made on behalf of the mobile app. */
export function authClient() {
  return createSupabaseClient(publicEnv.supabaseUrl, publicEnv.supabaseAnonKey, { auth: { persistSession: false, autoRefreshToken: false } });
}

/** Supabase client acting as the bearer of `token` (RLS applies, auth.uid() works in RPCs). */
export function userClient(token: string) {
  return createSupabaseClient(publicEnv.supabaseUrl, publicEnv.supabaseAnonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
}

export function bearerToken(req: NextRequest): string | null {
  const h = req.headers.get("authorization");
  if (!h?.toLowerCase().startsWith("bearer ")) return null;
  const t = h.slice(7).trim();
  return t.length > 20 ? t : null;
}

/** Validates the access token with Supabase Auth and loads the caller's own profile. */
export async function viewerFromToken(token: string | null): Promise<Viewer | null> {
  if (!token) return null;
  const { data, error } = await authClient().auth.getUser(token);
  if (error || !data.user) return null;
  const user = data.user;
  const { data: p } = await createAdminClient()
    .from("profiles")
    .select("full_name, avatar_url, role, account_type, account_status, email_verified_at, phone, phone_verified_at, identity_status, home_locality_id, created_at")
    .eq("id", user.id)
    .maybeSingle();
  if (!p) return null;
  return {
    id: user.id,
    email: user.email ?? null,
    fullName: p.full_name,
    avatarUrl: p.avatar_url,
    role: p.role,
    accountType: p.account_type,
    accountStatus: p.account_status,
    emailVerified: Boolean(p.email_verified_at ?? user.email_confirmed_at),
    phone: p.phone,
    phoneVerified: Boolean(p.phone_verified_at),
    identityStatus: p.identity_status,
    homeLocalityId: p.home_locality_id,
    createdAt: p.created_at,
  };
}

const SKIP_CAMELIZE = new Set(["attributes", "criteria"]);
const camel = (k: string) => k.replace(/_([a-z0-9])/g, (_, c: string) => c.toUpperCase());

/** Mobile clients send snake_case JSON; use-cases take camelCase. Free-form maps keep their keys. */
export function camelizeKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(camelizeKeys);
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value as Record<string, unknown>).map(([k, v]) => [camel(k), SKIP_CAMELIZE.has(k) ? v : camelizeKeys(v)]));
  }
  return value;
}

export async function readJson(req: NextRequest): Promise<Record<string, unknown>> {
  if (!req.headers.get("content-type")?.includes("application/json")) return {};
  try {
    const body = await req.json();
    return (body && typeof body === "object" ? camelizeKeys(body) : {}) as Record<string, unknown>;
  } catch {
    throw new ApiError(400, "Malformed JSON body.", "bad_request");
  }
}

/** Media is stored with the server-side Supabase origin; mobile devices may need a different, reachable origin. */
function rewriteMedia(json: string): string {
  const origin = process.env.API_MEDIA_ORIGIN;
  if (!origin || origin === publicEnv.supabaseUrl) return json;
  return json.split(publicEnv.supabaseUrl).join(origin.replace(/\/$/, ""));
}

export function json(data: unknown, status = 200) {
  return new NextResponse(rewriteMedia(JSON.stringify(data ?? null)), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
}

/** Maps thrown errors to safe JSON responses without leaking internals. */
export function errorResponse(e: unknown) {
  if (e instanceof ApiError) return json({ error: { code: e.code, message: e.message } }, e.status);
  if (e instanceof ZodError) {
    const fields: Record<string, string> = {};
    for (const i of e.issues) fields[i.path.join(".")] ??= i.message;
    return json({ error: { code: "validation", message: "Please check the highlighted fields.", fields } }, 422);
  }
  if (e instanceof Error) {
    const fieldErrors = (e as { fieldErrors?: Record<string, string> }).fieldErrors;
    if (e.name === "AuthorizationError") return json({ error: { code: "forbidden", message: e.message } }, 403);
    if (e.name === "RateLimitError") return json({ error: { code: "rate_limited", message: e.message } }, 429);
    if (["DomainError", "PricingError", "InvalidTransitionError"].includes(e.name)) {
      return json({ error: { code: "domain", message: e.message, ...(fieldErrors ? { fields: fieldErrors } : {}) } }, 409);
    }
    const code = (e as { code?: string }).code;
    if (code === "23P01") return json({ error: { code: "conflict", message: "Those dates were just booked by someone else. Please choose different dates." } }, 409);
    if (code === "23514") return json({ error: { code: "conflict", message: "That action is no longer possible for this booking. Refresh and try again." } }, 409);
    if (code === "42501") return json({ error: { code: "forbidden", message: "You are not allowed to do that." } }, 403);
    if (code === "23505") return json({ error: { code: "duplicate", message: "This has already been submitted." } }, 409);
    if (code === "PGRST116") return json({ error: { code: "not_found", message: "Not found." } }, 404);
  }
  console.error("[api] unexpected error", e);
  return json({ error: { code: "internal", message: "Something went wrong. Please try again." } }, 500);
}
