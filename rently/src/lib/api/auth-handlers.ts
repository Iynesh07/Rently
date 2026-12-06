import "server-only";
import { z } from "zod";
import { publicEnv } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";
import { rateLimit, LIMITS } from "@/lib/rate-limit";
import { ApiError, authClient, userClient, type ApiCtx } from "./core";

// Auth endpoints proxy Supabase Auth so the app needs a single base URL and only the public anon key stays server-side.

const Email = z.string().trim().email("Enter a valid email");
const Password = z.string().min(10, "Use at least 10 characters").max(72);

function limit(ctx: ApiCtx, name: string) {
  const ip = ctx.req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  if (!rateLimit(`api-auth:${name}:${ip}`, LIMITS.auth).ok) throw new ApiError(429, "Too many attempts. Try again later.", "rate_limited");
}

type Session = { access_token: string; refresh_token: string; expires_at?: number; expires_in: number; user: { id: string; email?: string } };

function sessionDto(s: Session) {
  return {
    access_token: s.access_token,
    refresh_token: s.refresh_token,
    expires_at: s.expires_at ?? Math.floor(Date.now() / 1000) + s.expires_in,
    user_id: s.user.id,
    email: s.user.email ?? null,
  };
}

export async function signUp(ctx: ApiCtx) {
  limit(ctx, "signup");
  const d = z.object({ email: Email, password: Password, fullName: z.string().trim().min(2).max(120) }).parse(ctx.body);
  const { error } = await authClient().auth.signUp({
    email: d.email,
    password: d.password,
    options: { data: { full_name: d.fullName }, emailRedirectTo: `${publicEnv.appUrl}/auth/callback?next=/profile` },
  });
  // Never reveal whether an email is already registered.
  if (error && !/registered|exists/i.test(error.message)) throw new ApiError(400, error.message, "auth");
  return { ok: true, message: "We sent a 6-digit code and a confirmation link to your email." };
}

export async function login(ctx: ApiCtx) {
  limit(ctx, "login");
  const d = z.object({ email: Email, password: z.string().min(1) }).parse(ctx.body);
  const { data, error } = await authClient().auth.signInWithPassword(d);
  if (error || !data.session) {
    throw new ApiError(401, error && /confirm/i.test(error.message) ? "Please confirm your email first." : "Email or password is incorrect.", "invalid_credentials");
  }
  return sessionDto(data.session);
}

export async function refresh(ctx: ApiCtx) {
  const d = z.object({ refreshToken: z.string().min(10) }).parse(ctx.body);
  const { data, error } = await authClient().auth.refreshSession({ refresh_token: d.refreshToken });
  if (error || !data.session) throw new ApiError(401, "Your session has expired. Please sign in again.", "session_expired");
  return sessionDto(data.session);
}

/** Sends a one-time code (and link) by email. Works for existing accounts only. */
export async function sendEmailOtp(ctx: ApiCtx) {
  limit(ctx, "otp");
  const d = z.object({ email: Email }).parse(ctx.body);
  await authClient().auth.signInWithOtp({ email: d.email, options: { shouldCreateUser: false } });
  return { ok: true, message: "If an account exists for that email, a 6-digit code is on its way." };
}

export async function verifyEmailOtp(ctx: ApiCtx) {
  limit(ctx, "otp-verify");
  const d = z.object({ email: Email, token: z.string().regex(/^\d{6,10}$/, "Enter the code from the email"), type: z.enum(["email", "signup"]).default("email") }).parse(ctx.body);
  const { data, error } = await authClient().auth.verifyOtp({ email: d.email, token: d.token, type: d.type });
  if (error || !data.session) throw new ApiError(401, "That code is invalid or has expired.", "invalid_otp");
  return sessionDto(data.session as Session);
}

export async function recover(ctx: ApiCtx) {
  limit(ctx, "recover");
  const d = z.object({ email: Email }).parse(ctx.body);
  await authClient().auth.resetPasswordForEmail(d.email, { redirectTo: `${publicEnv.appUrl}/auth/callback?next=/profile` });
  return { ok: true, message: "If an account exists, we emailed a reset code." };
}

export async function resetPassword(ctx: ApiCtx) {
  limit(ctx, "reset");
  const d = z.object({ email: Email, token: z.string().regex(/^\d{6,10}$/), password: Password }).parse(ctx.body);
  const client = authClient();
  const { data, error } = await client.auth.verifyOtp({ email: d.email, token: d.token, type: "recovery" });
  if (error || !data.session) throw new ApiError(401, "That code is invalid or has expired.", "invalid_otp");
  const scoped = userClient(data.session.access_token);
  const { error: upd } = await scoped.auth.updateUser({ password: d.password });
  if (upd) throw new ApiError(400, upd.message, "auth");
  return sessionDto(data.session as Session);
}

export async function logout(ctx: ApiCtx) {
  if (ctx.token) await createAdminClient().auth.admin.signOut(ctx.token).catch(() => undefined);
  return { ok: true };
}
