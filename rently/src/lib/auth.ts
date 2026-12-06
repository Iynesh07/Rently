import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export interface Viewer {
  id: string;
  email: string | null;
  fullName: string;
  avatarUrl: string | null;
  role: "member" | "admin";
  accountType: "individual" | "business";
  accountStatus: "active" | "suspended" | "deleted";
  emailVerified: boolean;
  phone: string | null;
  phoneVerified: boolean;
  identityStatus: "unverified" | "pending" | "verified" | "rejected";
  homeLocalityId: string | null;
  createdAt: string;
}

/** Reads the session (validated against Supabase Auth) and the caller's own profile. Deduped per request. */
export const getViewer = cache(async (): Promise<Viewer | null> => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const { data: p } = await supabase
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
});

export async function requireViewer(next?: string): Promise<Viewer> {
  const viewer = await getViewer();
  if (!viewer) redirect(`/login${next ? `?next=${encodeURIComponent(next)}` : ""}`);
  return viewer;
}

/** For mutations: the account must be active (suspended users can read but not act). */
export async function requireActiveViewer(): Promise<Viewer> {
  const viewer = await requireViewer();
  if (viewer.accountStatus !== "active") throw new AuthorizationError("Your account is suspended. Contact support to appeal.");
  return viewer;
}

export async function requireAdmin(): Promise<Viewer> {
  const viewer = await requireViewer("/admin");
  if (viewer.role !== "admin" || viewer.accountStatus !== "active") redirect("/");
  return viewer;
}

export class AuthorizationError extends Error {
  constructor(message = "You are not allowed to do that.") {
    super(message);
    this.name = "AuthorizationError";
  }
}

export function isVerifiedAccount(v: Viewer): boolean {
  return v.emailVerified && v.phoneVerified;
}
