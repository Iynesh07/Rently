"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { acceptBookingAction, appealAction, cancelBookingAction, declineBookingAction, startPaymentAction } from "@/app/actions/bookings";
import type { BookingStatus } from "@/lib/domain/booking-machine";

interface Props {
  bookingId: string;
  status: BookingStatus;
  party: "owner" | "renter" | null;
  requiresReview: boolean;
  reviewDeclined: boolean;
  handoverParties: string[];
  returnParties: string[];
  hasOpenClaim: boolean;
}

export function BookingActions(p: Props) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [reason, setReason] = useState("");
  const [mode, setMode] = useState<"none" | "decline" | "cancel" | "appeal">("none");

  const run = (fn: () => Promise<{ ok: boolean; error?: string } | void>, success?: string) =>
    start(async () => {
      const res = await fn();
      if (res && !res.ok) return void toast.error(res.error ?? "Something went wrong.");
      if (success) toast.success(success);
      setMode("none");
      router.refresh();
    });

  const text = (t: string) => <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{t}</p>;
  const reasonBox = (label: string, onConfirm: () => void) => (
    <div className="mt-4 grid gap-2">
      <Textarea value={reason} onChange={(e) => setReason(e.target.value)} placeholder={label} maxLength={300} className="min-h-20" />
      <div className="flex gap-2">
        <Button variant="destructive" size="sm" disabled={pending} onClick={onConfirm}>
          Confirm
        </Button>
        <Button variant="ghost" size="sm" onClick={() => setMode("none")}>
          Back
        </Button>
      </div>
    </div>
  );

  const myHandoverDone = p.party ? p.handoverParties.includes(p.party) : true;
  const myReturnDone = p.party ? p.returnParties.includes(p.party) : true;

  switch (p.status) {
    case "REQUESTED":
      if (p.party === "owner") {
        return (
          <div>
            {p.requiresReview ? text("Rently is reviewing this request against the published rental limits. You can accept once it is cleared.") : text("Check the renter's verification and renter rating, then accept or decline. Accepting reserves these dates.")}
            {mode === "decline" ? (
              reasonBox("Optional reason for the renter", () => run(() => declineBookingAction(p.bookingId, reason), "Request declined"))
            ) : (
              <div className="mt-4 flex flex-wrap gap-2">
                <Button disabled={pending || p.requiresReview} onClick={() => run(() => acceptBookingAction(p.bookingId), "Request accepted. The renter can now pay.")}>
                  Accept request
                </Button>
                <Button variant="outline" disabled={pending} onClick={() => setMode("decline")}>
                  Decline
                </Button>
              </div>
            )}
          </div>
        );
      }
      return (
        <div>
          {text(p.requiresReview ? "Your request is with Rently for a quick review, then the owner decides. You'll be notified." : "Waiting for the owner to accept. You won't be charged until they do.")}
          {mode === "cancel" ? (
            reasonBox("Why are you cancelling? (optional)", () => run(() => cancelBookingAction(p.bookingId, reason), "Request cancelled"))
          ) : (
            <Button variant="outline" className="mt-4" onClick={() => setMode("cancel")}>
              Cancel request
            </Button>
          )}
        </div>
      );

    case "OWNER_ACCEPTED":
    case "PAYMENT_PENDING":
      if (p.party === "renter") {
        return (
          <div>
            {text("The owner accepted. Pay to confirm; the deposit is shown separately and returned after the rental.")}
            <div className="mt-4 flex flex-wrap gap-2">
              {p.status === "OWNER_ACCEPTED" ? (
                <Button size="lg" disabled={pending} onClick={() => run(async () => (await startPaymentAction(p.bookingId)) ?? undefined)}>
                  Pay and confirm
                </Button>
              ) : (
                <Button asChild size="lg">
                  <Link href={`/checkout/${p.bookingId}`}>Continue to payment</Link>
                </Button>
              )}
              <Button variant="outline" onClick={() => setMode("cancel")}>
                Cancel
              </Button>
            </div>
            {mode === "cancel" ? reasonBox("Why are you cancelling? (optional)", () => run(() => cancelBookingAction(p.bookingId, reason), "Booking cancelled")) : null}
          </div>
        );
      }
      return (
        <div>
          {text("Waiting for the renter to pay. Dates are held for this booking.")}
          {mode === "cancel" ? (
            reasonBox("Reason (shared with the renter)", () => run(() => cancelBookingAction(p.bookingId, reason), "Booking cancelled"))
          ) : (
            <Button variant="outline" className="mt-4" onClick={() => setMode("cancel")}>
              Cancel booking
            </Button>
          )}
        </div>
      );

    case "CONFIRMED":
    case "HANDOVER_PENDING":
      return (
        <div>
          {text(
            myHandoverDone
              ? "You've recorded the handover. The rental starts when the other person records theirs."
              : "At handover, both of you photograph the item and complete the checklist. The rental starts once both records are in.",
          )}
          <div className="mt-4 flex flex-wrap gap-2">
            {!myHandoverDone && p.party ? (
              <Button asChild size="lg">
                <Link href={`/bookings/${p.bookingId}/handover`}>Record handover</Link>
              </Button>
            ) : null}
            {p.status === "CONFIRMED" ? (
              <Button variant="outline" onClick={() => setMode("cancel")}>
                Cancel booking
              </Button>
            ) : null}
          </div>
          {mode === "cancel"
            ? reasonBox(
                p.party === "renter" ? "Renter cancellations are refunded per the listing's cancellation policy. The deposit is always refunded in full." : "Owner cancellations refund the renter in full.",
                () => run(() => cancelBookingAction(p.bookingId, reason), "Booking cancelled and refund initiated"),
              )
            : null}
        </div>
      );

    case "ACTIVE":
      return (
        <div>
          {text(p.party === "renter" ? "Enjoy the rental. When you return the item, photograph it from the same angles as at handover." : "The item is with the renter. Record the return when you get it back.")}
          <div className="mt-4 flex flex-wrap gap-2">
            {p.party ? (
              <Button asChild size="lg">
                <Link href={`/bookings/${p.bookingId}/return`}>{p.party === "renter" ? "Return item" : "Record return"}</Link>
              </Button>
            ) : null}
          </div>
        </div>
      );

    case "RETURN_REQUESTED":
    case "RETURN_INSPECTION":
      if (p.party === "owner") {
        return (
          <div>
            {text("Compare the item with the handover photos. Release the deposit if everything is fine, or raise a claim with evidence. You can't deduct anything yourself.")}
            <Button asChild size="lg" className="mt-4">
              <Link href={`/bookings/${p.bookingId}/return`}>Inspect return</Link>
            </Button>
          </div>
        );
      }
      return (
        <div>
          {text("The owner is inspecting the return. Your deposit is released once they confirm, or after a claim is resolved.")}
          {!myReturnDone && p.party ? (
            <Button asChild variant="outline" className="mt-4">
              <Link href={`/bookings/${p.bookingId}/return`}>Add your return photos</Link>
            </Button>
          ) : null}
        </div>
      );

    case "DISPUTE_OPEN":
      return text(p.party === "renter" ? "The owner raised a claim. Review it below and accept or contest it. Nothing is deducted without your agreement or a Rently decision." : "Your claim is open. Rently will decide if the renter contests it.");

    case "COMPLETED":
      return text("This rental is complete and the deposit has been settled. Reviews are open for both sides.");

    case "CANCELLED":
      return (
        <div>
          {text("This booking was cancelled.")}
          {p.reviewDeclined && p.party === "renter" ? (
            mode === "appeal" ? (
              <div className="mt-4 grid gap-2">
                <Textarea value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Explain why you think the decision should be reconsidered" className="min-h-24" />
                <Button size="sm" disabled={pending || reason.trim().length < 10} onClick={() => run(() => appealAction(p.bookingId, reason), "Appeal sent. A person will review it.")}>
                  Send appeal
                </Button>
              </div>
            ) : (
              <Button variant="outline" className="mt-4" onClick={() => setMode("appeal")}>
                Appeal this decision
              </Button>
            )
          ) : null}
        </div>
      );

    default:
      return text("Refund in progress or complete. Refunds are processed by the payment provider and may take a few working days to reflect.");
  }
}
