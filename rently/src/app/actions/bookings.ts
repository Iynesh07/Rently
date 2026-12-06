"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import type { z } from "zod";
import { requireActiveViewer, type Viewer } from "@/lib/auth";
import { runAction, type ActionResult } from "@/lib/action-result";
import * as uc from "@/lib/usecases/bookings";

function refresh(id: string) {
  revalidatePath(`/bookings/${id}`);
  revalidatePath("/dashboard", "layout");
}

async function act<T>(bookingId: string | null, fn: (v: Viewer) => Promise<T>): Promise<ActionResult<T>> {
  return runAction(async () => {
    const out = await fn(await requireActiveViewer());
    if (bookingId) refresh(bookingId);
    return out;
  });
}

export async function requestBookingAction(input: z.input<typeof uc.RequestSchema>): Promise<ActionResult<{ bookingId: string; review: boolean; reasons: string[] }>> {
  return act(null, (v) => uc.requestBooking(v, input));
}

export async function acceptBookingAction(bookingId: string): Promise<ActionResult> {
  return act(bookingId, (v) => uc.accept(v, bookingId));
}

export async function declineBookingAction(bookingId: string, reason: string): Promise<ActionResult> {
  return act(bookingId, (v) => uc.decline(v, bookingId, reason));
}

export async function cancelBookingAction(bookingId: string, reason: string): Promise<ActionResult> {
  return act(bookingId, (v) => uc.cancel(v, bookingId, reason));
}

export async function startPaymentAction(bookingId: string) {
  const res = await act(bookingId, (v) => uc.startPayment(v, bookingId));
  if (res.ok) redirect(`/checkout/${bookingId}`);
  return res;
}

export async function confirmGatewayPaymentAction(bookingId: string, input: z.input<typeof uc.GatewayResult>): Promise<ActionResult> {
  return act(bookingId, (v) => uc.confirmGatewayPayment(v, input));
}

export async function sandboxPayAction(bookingId: string, orderId: string, outcome: "success" | "failure"): Promise<ActionResult> {
  return act(bookingId, (v) => uc.sandboxPay(v, bookingId, orderId, outcome));
}

export async function submitHandoverAction(bookingId: string, stage: "handover" | "return", evidence: string[], checklist: z.input<typeof uc.ChecklistSchema>): Promise<ActionResult> {
  return act(bookingId, (v) => uc.recordCondition(v, bookingId, stage, evidence, checklist));
}

export async function completeInspectionAction(bookingId: string): Promise<ActionResult> {
  return act(bookingId, (v) => uc.completeInspection(v, bookingId));
}

export async function raiseClaimAction(bookingId: string, input: z.input<typeof uc.ClaimSchema>): Promise<ActionResult> {
  return act(bookingId, (v) => uc.raiseClaim(v, bookingId, input));
}

export async function respondClaimAction(bookingId: string, claimId: string, response: "accept" | "contest", text: string, evidence: string[]): Promise<ActionResult> {
  return act(bookingId, (v) => uc.respondClaim(v, claimId, response, text, evidence));
}

export async function withdrawClaimAction(bookingId: string, claimId: string): Promise<ActionResult> {
  return act(bookingId, (v) => uc.withdrawClaim(v, claimId));
}

export async function submitReviewAction(bookingId: string, type: "renter_to_owner" | "owner_to_renter" | "product", criteria: Record<string, number>, text: string): Promise<ActionResult> {
  return act(bookingId, (v) => uc.review(v, bookingId, type, criteria, text));
}

export async function sendMessageAction(bookingId: string, content: string, attachments: string[] = []): Promise<ActionResult> {
  return act(bookingId, (v) => uc.sendMessage(v, bookingId, content, attachments));
}

export async function markMessagesReadAction(bookingId: string): Promise<void> {
  await uc.markMessagesRead(await requireActiveViewer(), bookingId);
}

export async function appealAction(bookingId: string, message: string): Promise<ActionResult> {
  return act(null, (v) => uc.appeal(v, bookingId, message));
}

export async function reportAction(input: z.input<typeof uc.ReportSchema>): Promise<ActionResult> {
  return act(null, (v) => uc.report(v, input));
}
