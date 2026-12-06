"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import type { z } from "zod";
import { requireActiveViewer } from "@/lib/auth";
import { runAction, type ActionResult } from "@/lib/action-result";
import * as uc from "@/lib/usecases/listings";
import type { ListingDraft } from "@/lib/ai/schema";

function touch(id: string) {
  revalidatePath(`/listings/${id}/edit`);
}

async function act<T>(id: string | null, fn: (v: Awaited<ReturnType<typeof requireActiveViewer>>) => Promise<T>): Promise<ActionResult<T>> {
  return runAction(async () => {
    const viewer = await requireActiveViewer();
    const out = await fn(viewer);
    if (id) touch(id);
    return out;
  });
}

export async function startListingAction() {
  const viewer = await requireActiveViewer();
  const id = await uc.startListing(viewer);
  redirect(`/listings/${id}/edit?step=1`);
}

export async function deleteMediaAction(productId: string, mediaId: string): Promise<ActionResult> {
  return act(productId, (v) => uc.deleteMedia(v, productId, mediaId));
}

export async function setCategoryAction(productId: string, categoryId: string): Promise<ActionResult> {
  return act(productId, (v) => uc.setCategory(v, productId, categoryId));
}

export async function analyzePhotosAction(productId: string): Promise<ActionResult<ListingDraft>> {
  return act(productId, (v) => uc.analyzePhotos(v, productId));
}

export async function saveDetailsAction(productId: string, input: z.input<typeof uc.DetailsSchema>): Promise<ActionResult> {
  return act(productId, (v) => uc.saveDetails(v, productId, input));
}

export async function saveConditionAction(productId: string, input: z.input<typeof uc.ConditionSchema>): Promise<ActionResult> {
  return act(productId, (v) => uc.saveCondition(v, productId, input));
}

export async function savePricingAction(productId: string, input: z.input<typeof uc.PricingSchema>): Promise<ActionResult> {
  return act(productId, (v) => uc.savePricing(v, productId, input));
}

export async function addBlockAction(productId: string, input: z.input<typeof uc.BlockSchema>): Promise<ActionResult> {
  return act(productId, (v) => uc.addBlock(v, productId, input));
}

export async function removeBlockAction(productId: string, blockId: string): Promise<ActionResult> {
  return act(productId, (v) => uc.removeBlock(v, productId, blockId));
}

export async function saveDepositAction(productId: string, input: z.input<typeof uc.DepositSchema>): Promise<ActionResult> {
  return act(productId, (v) => uc.saveDeposit(v, productId, input));
}

export async function savePickupAction(productId: string, input: z.input<typeof uc.PickupSchema>): Promise<ActionResult> {
  return act(productId, (v) => uc.savePickup(v, productId, input));
}

export async function generateDescriptionAction(productId: string): Promise<ActionResult<string>> {
  return act(null, (v) => uc.generateDescription(v, productId));
}

export async function saveDescriptionAction(productId: string, description: string): Promise<ActionResult> {
  return act(productId, (v) => uc.saveDescription(v, productId, description));
}

export async function submitListingAction(productId: string): Promise<ActionResult<string>> {
  const res = await act(productId, (v) => uc.submitListing(v, productId));
  revalidatePath("/dashboard/listings");
  return res;
}

export async function pauseListingAction(productId: string, paused: boolean): Promise<ActionResult> {
  const res = await act(null, (v) => uc.pauseListing(v, productId, paused));
  revalidatePath("/dashboard/listings");
  return res;
}

export async function deleteDraftAction(productId: string): Promise<ActionResult> {
  const res = await act(null, (v) => uc.deleteDraft(v, productId));
  revalidatePath("/dashboard/listings");
  return res;
}

export async function requestRenderAction(productId: string, templateId: string): Promise<ActionResult<string>> {
  return act(productId, (v) => uc.startRender(v, productId, templateId));
}

export async function retryRenderAction(productId: string, jobId: string): Promise<ActionResult> {
  return act(productId, (v) => uc.retryRenderJob(v, jobId));
}
