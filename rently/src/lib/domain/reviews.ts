import type { BookingStatus } from "./booking-machine";

export type ReviewType = "renter_to_owner" | "owner_to_renter" | "product";

export interface ReviewableBooking {
  id: string;
  owner_id: string;
  renter_id: string;
  product_id: string;
  booking_status: BookingStatus;
}

export const REVIEW_CRITERIA: Record<ReviewType, { key: string; label: string }[]> = {
  owner_to_renter: [
    { key: "return_punctuality", label: "Return punctuality" },
    { key: "product_handling", label: "Product handling" },
    { key: "communication", label: "Communication" },
    { key: "agreement_compliance", label: "Followed the agreement" },
  ],
  renter_to_owner: [
    { key: "owner_communication", label: "Owner communication" },
    { key: "handover_experience", label: "Handover experience" },
  ],
  product: [
    { key: "product_accuracy", label: "Matched the listing" },
    { key: "product_condition", label: "Product condition" },
  ],
};

export type ReviewCheck = { ok: true; revieweeId: string | null } | { ok: false; reason: string };

/** Mirrors the reviews_validate() trigger so the UI can explain why a review is not possible. */
export function checkReviewPermission(
  booking: ReviewableBooking,
  reviewerId: string,
  type: ReviewType,
  existingTypesByReviewer: ReviewType[],
): ReviewCheck {
  if (booking.booking_status !== "COMPLETED") {
    return { ok: false, reason: "Reviews open once the rental is completed." };
  }
  if (existingTypesByReviewer.includes(type)) {
    return { ok: false, reason: "You have already submitted this review." };
  }
  if (type === "owner_to_renter") {
    return reviewerId === booking.owner_id
      ? { ok: true, revieweeId: booking.renter_id }
      : { ok: false, reason: "Only the owner can review the renter." };
  }
  if (reviewerId !== booking.renter_id) {
    return { ok: false, reason: "Only the renter can review the owner and the product." };
  }
  return { ok: true, revieweeId: type === "renter_to_owner" ? booking.owner_id : null };
}

export function overallFromCriteria(criteria: Record<string, number>): number {
  const values = Object.values(criteria).filter((v) => v >= 1 && v <= 5);
  if (values.length === 0) throw new Error("Rate at least one criterion.");
  return Math.round(values.reduce((a, b) => a + b, 0) / values.length);
}
