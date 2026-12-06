import "server-only";
import { createHmac, randomInt, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { AuthorizationError, type Viewer } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { DomainError } from "@/lib/action-result";
import { enforceRateLimit, LIMITS } from "@/lib/rate-limit";
import { audit } from "@/lib/audit";

// Profile use-cases shared by web server actions and the mobile REST API.

const db = () => createAdminClient();

function ensureActive(viewer: Viewer) {
  if (viewer.accountStatus !== "active") throw new AuthorizationError("Your account is suspended. Contact support to appeal.");
}

export const ProfileSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  bio: z.string().trim().max(600).optional().nullable(),
  homeLocalityId: z.string().uuid().nullable(),
});

/** Only presentational fields; role, status and verification are never writable here. */
export async function updateProfile(viewer: Viewer, input: z.input<typeof ProfileSchema>) {
  ensureActive(viewer);
  const d = ProfileSchema.parse(input);
  const { error } = await db().from("profiles").update({ full_name: d.fullName, bio: d.bio || null, home_locality_id: d.homeLocalityId }).eq("id", viewer.id);
  if (error) throw Object.assign(new Error(error.message), { code: error.code });
}

const otpSecret = () => process.env.OTP_SECRET ?? process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
const hashCode = (userId: string, phone: string, code: string) => createHmac("sha256", otpSecret()).update(`${userId}|${phone}|${code}`).digest("hex");

export const Phone = z
  .string()
  .trim()
  .transform((v) => v.replace(/[\s-]/g, ""))
  .transform((v) => (v.startsWith("+91") ? v : `+91${v.replace(/^0/, "")}`))
  .pipe(z.string().regex(/^\+91[6-9][0-9]{9}$/, "Enter a valid Indian mobile number"));

/**
 * Sends a mobile OTP. Without an SMS provider (development), the code is returned and clearly
 * labelled as a sandbox code. In production this refuses to run without a provider.
 */
export async function sendPhoneOtp(viewer: Viewer, phoneInput: string): Promise<{ sandboxCode?: string }> {
  ensureActive(viewer);
  enforceRateLimit(`otp:${viewer.id}`, LIMITS.otp);
  const phone = Phone.parse(phoneInput);
  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  const { error } = await db().from("phone_verifications").insert({ user_id: viewer.id, phone, code_hash: hashCode(viewer.id, phone, code), expires_at: new Date(Date.now() + 10 * 60_000).toISOString() });
  if (error) throw new DomainError("Could not start verification.");
  const smsConfigured = Boolean(process.env.SMS_PROVIDER && process.env.SMS_PROVIDER !== "none");
  if (!smsConfigured) {
    if (process.env.NODE_ENV === "production") throw new DomainError("Mobile verification is not available yet.");
    return { sandboxCode: code };
  }
  // Production SMS/WhatsApp delivery goes here (DLT-registered template).
  return {};
}

export async function verifyPhoneOtp(viewer: Viewer, phoneInput: string, code: string) {
  ensureActive(viewer);
  enforceRateLimit(`otp-verify:${viewer.id}`, LIMITS.otp);
  const phone = Phone.parse(phoneInput);
  const { data: row } = await db()
    .from("phone_verifications")
    .select("*")
    .eq("user_id", viewer.id)
    .eq("phone", phone)
    .is("consumed_at", null)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!row || new Date(row.expires_at) < new Date() || row.attempts >= 5) throw new DomainError("The code has expired. Request a new one.");
  await db().from("phone_verifications").update({ attempts: row.attempts + 1 }).eq("id", row.id);
  const expected = Buffer.from(row.code_hash);
  const given = Buffer.from(hashCode(viewer.id, phone, z.string().regex(/^\d{6}$/).parse(code)));
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) throw new DomainError("That code is not correct.");
  await db().from("phone_verifications").update({ consumed_at: new Date().toISOString() }).eq("id", row.id);
  await db().from("profiles").update({ phone, phone_verified_at: new Date().toISOString() }).eq("id", viewer.id);
  await audit(viewer.id, "profile.phone_verified", "profile", viewer.id);
}

/** Identity verification placeholder: marks the request as pending for manual/provider review. No documents are stored. */
export async function requestIdentity(viewer: Viewer) {
  ensureActive(viewer);
  if (!viewer.emailVerified || !viewer.phoneVerified) throw new DomainError("Verify your email and mobile first.");
  if (viewer.identityStatus === "verified" || viewer.identityStatus === "pending") return;
  await db().from("profiles").update({ identity_status: "pending" }).eq("id", viewer.id);
  await audit(viewer.id, "profile.identity_requested", "profile", viewer.id);
}

export const BusinessSchema = z.object({ name: z.string().trim().min(2).max(120), description: z.string().trim().max(1000).optional().nullable() });

export async function saveBusiness(viewer: Viewer, input: z.input<typeof BusinessSchema>) {
  ensureActive(viewer);
  const d = BusinessSchema.parse(input);
  const { data: existing } = await db().from("businesses").select("id").eq("owner_id", viewer.id).maybeSingle();
  if (existing) await db().from("businesses").update({ business_name: d.name, description: d.description || null }).eq("id", existing.id);
  else await db().from("businesses").insert({ owner_id: viewer.id, business_name: d.name, description: d.description || null });
  await db().from("profiles").update({ account_type: "business" }).eq("id", viewer.id);
  const { data: biz } = await db().from("businesses").select("id").eq("owner_id", viewer.id).single();
  await db().from("products").update({ business_id: biz!.id }).eq("owner_id", viewer.id).is("business_id", null);
}

export async function requestDeletion(viewer: Viewer) {
  const { count } = await db()
    .from("bookings")
    .select("id", { count: "exact", head: true })
    .or(`owner_id.eq.${viewer.id},renter_id.eq.${viewer.id}`)
    .not("booking_status", "in", "(COMPLETED,CANCELLED,REFUNDED,DRAFT)");
  if ((count ?? 0) > 0) throw new DomainError("Finish or cancel your open bookings before requesting deletion.");
  await db().from("profiles").update({ deletion_requested_at: new Date().toISOString() }).eq("id", viewer.id);
  await db().from("products").update({ status: "archived" }).eq("owner_id", viewer.id).in("status", ["published", "paused", "draft", "pending_review"]);
  await audit(viewer.id, "profile.deletion_requested", "profile", viewer.id);
}
