import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { check } from "@/lib/db";
import { DomainError } from "@/lib/action-result";
import type { Viewer } from "@/lib/auth";
import { checkReviewPermission, overallFromCriteria, REVIEW_CRITERIA, type ReviewType } from "@/lib/domain/reviews";
import { notify } from "@/lib/notifications";
import { loadBooking } from "./bookings";

export async function existingReviewTypes(bookingId: string, reviewerId: string): Promise<ReviewType[]> {
  const { data } = await createAdminClient().from("reviews").select("review_type").eq("booking_id", bookingId).eq("reviewer_id", reviewerId);
  return (data ?? []).map((r: { review_type: ReviewType }) => r.review_type);
}

export async function submitReview(viewer: Viewer, bookingId: string, type: ReviewType, criteria: Record<string, number>, text: string) {
  const booking = await loadBooking(bookingId);
  const existing = await existingReviewTypes(bookingId, viewer.id);
  const perm = checkReviewPermission(booking, viewer.id, type, existing);
  if (!perm.ok) throw new DomainError(perm.reason);

  const allowedKeys = new Set(REVIEW_CRITERIA[type].map((c) => c.key));
  const clean: Record<string, number> = {};
  for (const [k, v] of Object.entries(criteria)) {
    if (allowedKeys.has(k) && Number.isInteger(v) && v >= 1 && v <= 5) clean[k] = v;
  }
  const rating = overallFromCriteria(clean);

  check(
    await createAdminClient().from("reviews").insert({
      booking_id: bookingId,
      reviewer_id: viewer.id,
      reviewee_id: perm.revieweeId,
      product_id: booking.product_id,
      review_type: type,
      rating,
      criteria: clean,
      review_text: text.trim().slice(0, 2000) || null,
    }),
  );
  if (perm.revieweeId) {
    await notify({ userId: perm.revieweeId, type: "review_received", title: "You received a new review", link: `/users/${perm.revieweeId}` });
  }
}
