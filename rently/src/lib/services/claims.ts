import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { check, must } from "@/lib/db";
import { DomainError } from "@/lib/action-result";
import { AuthorizationError, type Viewer } from "@/lib/auth";
import { isChargeable, validateResolution, type ClaimType } from "@/lib/domain/disputes";
import { notify } from "@/lib/notifications";
import { audit } from "@/lib/audit";
import { assertEvidencePaths } from "@/lib/storage";
import { loadBooking, loadBookingForViewer, transition } from "./bookings";
import { settleDeposit } from "./payments";

const db = () => createAdminClient();

interface ClaimRow {
  id: string;
  booking_id: string;
  raised_by: string;
  claim_type: ClaimType;
  estimated_cost_paise: number;
  renter_response: "accept" | "contest" | null;
  resolution_status: string;
}

async function event(claimId: string, bookingId: string, actorId: string | null, action: string, note?: string, metadata: Record<string, unknown> = {}) {
  check(await db().from("dispute_events").insert({ claim_id: claimId, booking_id: bookingId, actor_id: actorId, action, note: note ?? null, metadata }));
}

async function adminIds(): Promise<string[]> {
  const { data } = await db().from("profiles").select("id").eq("role", "admin").eq("account_status", "active");
  return (data ?? []).map((r: { id: string }) => r.id);
}

export async function raiseClaim(
  viewer: Viewer,
  bookingId: string,
  input: { claimType: ClaimType; description: string; evidencePaths: string[]; estimatedCostPaise: number },
) {
  const { booking, party } = await loadBookingForViewer(bookingId, viewer);
  if (party !== "owner") throw new AuthorizationError("Only the owner can raise a damage claim.");
  if (!isChargeable(input.claimType)) {
    throw new DomainError("Normal wear and tear or pre-existing damage cannot be claimed against the deposit.");
  }
  const allowedFrom = ["RETURN_REQUESTED", "RETURN_INSPECTION", ...(input.claimType === "non_return" || input.claimType === "theft" ? ["ACTIVE"] : [])];
  if (!allowedFrom.includes(booking.booking_status)) throw new DomainError("A claim can be raised during return inspection (or for a non-return while active).");
  const paths = assertEvidencePaths(booking.id, input.evidencePaths);
  if (paths.length === 0) throw new DomainError("Attach photo evidence for the claim.");

  const claim = must(
    await db()
      .from("damage_claims")
      .insert({
        booking_id: booking.id,
        raised_by: viewer.id,
        claim_type: input.claimType,
        claim_description: input.description,
        evidence_paths: paths,
        estimated_cost_paise: input.estimatedCostPaise,
      })
      .select("*")
      .single(),
  ) as ClaimRow;
  await transition(booking, "DISPUTE_OPEN", "owner", viewer.id, { note: `Claim raised: ${input.claimType}` });
  await event(claim.id, booking.id, viewer.id, "claim_raised", input.description, { amount: input.estimatedCostPaise, type: input.claimType });
  await notify([
    { userId: booking.renter_id, type: "claim_raised", title: "The owner raised a damage claim", body: "Review the evidence and accept or contest it. Nothing is deducted without your agreement or a Rently decision.", link: `/bookings/${booking.id}`, external: true },
    ...(await adminIds()).map((id) => ({ userId: id, type: "dispute_opened", title: "New damage claim", link: `/admin/disputes/${claim.id}` })),
  ]);
  await audit(viewer.id, "claim.raised", "damage_claim", claim.id, { bookingId: booking.id });
  return claim;
}

export async function respondToClaim(
  viewer: Viewer,
  claimId: string,
  input: { response: "accept" | "contest"; text: string; evidencePaths: string[] },
) {
  const claim = must(await db().from("damage_claims").select("*").eq("id", claimId).maybeSingle()) as ClaimRow;
  const booking = await loadBooking(claim.booking_id);
  if (booking.renter_id !== viewer.id) throw new AuthorizationError("Only the renter can respond to this claim.");
  if (claim.resolution_status !== "open") throw new DomainError("This claim is no longer awaiting your response.");
  const paths = assertEvidencePaths(booking.id, input.evidencePaths);

  check(
    await db()
      .from("damage_claims")
      .update({
        renter_response: input.response,
        renter_response_text: input.text || null,
        renter_evidence_paths: paths,
        resolution_status: input.response === "accept" ? "agreed" : "under_review",
      })
      .eq("id", claimId),
  );
  await event(claimId, booking.id, viewer.id, input.response === "accept" ? "renter_accepted" : "renter_contested", input.text);

  if (input.response === "accept") {
    await finalize(claimId, booking.id, claim.estimated_cost_paise, "agreed", viewer.id, "Renter accepted the claim");
    return;
  }
  await notify([
    { userId: booking.owner_id, type: "claim_contested", title: "The renter contested your claim", body: "Rently will review the evidence from both sides.", link: `/bookings/${booking.id}` },
    ...(await adminIds()).map((id) => ({ userId: id, type: "dispute_review", title: "Contested claim needs review", link: `/admin/disputes/${claimId}` })),
  ]);
}

export async function withdrawClaim(viewer: Viewer, claimId: string) {
  const claim = must(await db().from("damage_claims").select("*").eq("id", claimId).maybeSingle()) as ClaimRow;
  if (claim.raised_by !== viewer.id) throw new AuthorizationError();
  if (!["open", "under_review"].includes(claim.resolution_status)) throw new DomainError("This claim can no longer be withdrawn.");
  await event(claimId, claim.booking_id, viewer.id, "claim_withdrawn");
  await finalize(claimId, claim.booking_id, 0, "withdrawn", viewer.id, "Claim withdrawn by owner");
}

export async function adminResolveClaim(admin: Viewer, claimId: string, input: { amountPaise: number; note: string }) {
  if (admin.role !== "admin") throw new AuthorizationError();
  const claim = must(await db().from("damage_claims").select("*").eq("id", claimId).maybeSingle()) as ClaimRow;
  if (!["open", "under_review", "renter_responded"].includes(claim.resolution_status)) throw new DomainError("This claim is already resolved.");
  const err = validateResolution({
    claimType: claim.claim_type,
    claimedPaise: claim.estimated_cost_paise,
    resolutionPaise: input.amountPaise,
    path: "admin_decision",
    renterResponse: claim.renter_response,
  });
  if (err) throw new DomainError(err);
  if (input.note.trim().length < 10) throw new DomainError("Record the reasoning for the decision (at least 10 characters).");
  await event(claimId, claim.booking_id, admin.id, "admin_decision", input.note, { amount: input.amountPaise });
  await finalize(claimId, claim.booking_id, input.amountPaise, input.amountPaise > 0 ? "resolved" : "rejected", admin.id, input.note);
  await audit(admin.id, "claim.resolved", "damage_claim", claimId, { amount: input.amountPaise });
}

async function finalize(claimId: string, bookingId: string, amountPaise: number, status: "agreed" | "resolved" | "rejected" | "withdrawn", actorId: string, note: string) {
  const booking = await loadBooking(bookingId);
  const settlement = await settleDeposit(booking, amountPaise, note);
  check(
    await db()
      .from("damage_claims")
      .update({
        resolution_status: status === "agreed" ? "resolved" : status,
        resolution_amount_paise: amountPaise,
        resolution_note: note,
        decided_by: actorId,
        decided_at: new Date().toISOString(),
      })
      .eq("id", claimId),
  );
  await event(claimId, bookingId, actorId, "deposit_settled", undefined, { ...settlement });
  if (booking.booking_status === "DISPUTE_OPEN") {
    await transition(booking, "COMPLETED", "system", actorId, { note: `Dispute closed (${status})` });
  }
  await notify([
    { userId: booking.renter_id, type: "claim_resolved", title: "Damage claim resolved", body: `Deposit refund: Rs ${(settlement.refundPaise / 100).toFixed(0)}. Deduction: Rs ${(settlement.deductionPaise / 100).toFixed(0)}.`, link: `/bookings/${bookingId}`, external: true },
    { userId: booking.owner_id, type: "claim_resolved", title: "Damage claim resolved", body: settlement.shortfallPaise > 0 ? "The approved amount exceeds the deposit; Rently support will contact you about the remainder." : undefined, link: `/bookings/${bookingId}`, external: true },
  ]);
}
