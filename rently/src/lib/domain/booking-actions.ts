import type { BookingStatus } from "./booking-machine";
import type { ReviewType } from "./reviews";

export type BookingAction =
  | "accept"
  | "decline"
  | "cancel"
  | "pay"
  | "continue_payment"
  | "record_handover"
  | "record_return"
  | "inspect_return"
  | "respond_claim"
  | "withdraw_claim"
  | "appeal"
  | `review:${ReviewType}`;

export interface BookingActionInput {
  status: BookingStatus;
  party: "owner" | "renter" | null;
  requiresReview: boolean;
  reviewDeclined: boolean;
  handoverParties: string[];
  returnParties: string[];
  openClaim: { status: string; raisedByViewer: boolean } | null;
  reviewsAvailable: ReviewType[];
}

/**
 * What the current participant may do next. Clients render buttons from this list; every action is
 * still re-validated by the server when performed.
 */
export function bookingActions(i: BookingActionInput): BookingAction[] {
  const out: BookingAction[] = [];
  if (!i.party) return out;
  const mine = (list: string[]) => list.includes(i.party!);
  switch (i.status) {
    case "REQUESTED":
      if (i.party === "owner") {
        if (!i.requiresReview) out.push("accept");
        out.push("decline");
      } else out.push("cancel");
      break;
    case "OWNER_ACCEPTED":
      if (i.party === "renter") out.push("pay");
      out.push("cancel");
      break;
    case "PAYMENT_PENDING":
      if (i.party === "renter") out.push("continue_payment", "cancel");
      break;
    case "CONFIRMED":
      if (!mine(i.handoverParties)) out.push("record_handover");
      out.push("cancel");
      break;
    case "HANDOVER_PENDING":
      if (!mine(i.handoverParties)) out.push("record_handover");
      break;
    case "ACTIVE":
      out.push("record_return");
      break;
    case "RETURN_REQUESTED":
    case "RETURN_INSPECTION":
      if (!mine(i.returnParties)) out.push("record_return");
      else if (i.party === "owner") out.push("inspect_return");
      break;
    case "DISPUTE_OPEN":
      if (i.openClaim) {
        if (i.party === "renter" && i.openClaim.status === "open") out.push("respond_claim");
        if (i.party === "owner" && i.openClaim.raisedByViewer && ["open", "under_review"].includes(i.openClaim.status)) out.push("withdraw_claim");
      }
      break;
    case "CANCELLED":
      if (i.party === "renter" && i.reviewDeclined) out.push("appeal");
      break;
    default:
      break;
  }
  for (const t of i.reviewsAvailable) out.push(`review:${t}`);
  return out;
}
