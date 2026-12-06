"use server";

import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { publicEnv } from "@/lib/env";
import { rateLimit, LIMITS } from "@/lib/rate-limit";
import type { ActionResult } from "@/lib/action-result";

async function clientKey(prefix: string) {
  const h = await headers();
  return `${prefix}:${h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local"}`;
}

function safeNext(next: unknown): string {
  const v = typeof next === "string" ? next : "";
  return v.startsWith("/") && !v.startsWith("//") ? v : "/dashboard";
}

const SignUp = z.object({
  fullName: z.string().trim().min(2, "Enter your name").max(120),
  email: z.string().trim().email("Enter a valid email"),
  password: z.string().min(10, "Use at least 10 characters").max(72),
  accept: z.literal("on", { message: "Please accept the terms to continue" }),
});

export async function signUpAction(_: unknown, form: FormData): Promise<ActionResult> {
  if (!rateLimit(await clientKey("signup"), LIMITS.auth).ok) return { ok: false, error: "Too many attempts. Try again later." };
  const parsed = SignUp.safeParse(Object.fromEntries(form));
  if (!parsed.success) {
    return { ok: false, error: "Please check the form.", fieldErrors: Object.fromEntries(parsed.error.issues.map((i) => [String(i.path[0]), i.message])) };
  }
  const supabase = await createClient();
  const { error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: { data: { full_name: parsed.data.fullName }, emailRedirectTo: `${publicEnv.appUrl}/auth/callback?next=/profile` },
  });
  // Do not reveal whether an email is already registered.
  if (error && !/registered|exists/i.test(error.message)) return { ok: false, error: error.message };
  return { ok: true, message: "Check your inbox to confirm your email address." };
}

const SignIn = z.object({ email: z.string().trim().email(), password: z.string().min(1), next: z.string().optional() });

export async function signInAction(_: unknown, form: FormData): Promise<ActionResult> {
  if (!rateLimit(await clientKey("signin"), LIMITS.auth).ok) return { ok: false, error: "Too many attempts. Try again later." };
  const parsed = SignIn.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { ok: false, error: "Enter your email and password." };
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email: parsed.data.email, password: parsed.data.password });
  if (error) {
    return { ok: false, error: /confirm/i.test(error.message) ? "Please confirm your email first (check your inbox)." : "Email or password is incorrect." };
  }
  redirect(safeNext(parsed.data.next));
}

export async function magicLinkAction(_: unknown, form: FormData): Promise<ActionResult> {
  if (!rateLimit(await clientKey("magic"), LIMITS.auth).ok) return { ok: false, error: "Too many attempts. Try again later." };
  const email = z.string().trim().email().safeParse(form.get("email"));
  if (!email.success) return { ok: false, error: "Enter a valid email." };
  const supabase = await createClient();
  await supabase.auth.signInWithOtp({
    email: email.data,
    options: { shouldCreateUser: false, emailRedirectTo: `${publicEnv.appUrl}/auth/callback?next=${encodeURIComponent(safeNext(form.get("next")))}` },
  });
  return { ok: true, message: "If an account exists for that email, a sign-in link is on its way." };
}

export async function signOutAction() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/");
}
