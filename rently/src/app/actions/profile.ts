"use server";

import { revalidatePath } from "next/cache";
import type { z } from "zod";
import { requireActiveViewer, requireViewer } from "@/lib/auth";
import { runAction, type ActionResult } from "@/lib/action-result";
import * as uc from "@/lib/usecases/profile";

async function act<T>(fn: () => Promise<T>): Promise<ActionResult<T>> {
  return runAction(async () => {
    const out = await fn();
    revalidatePath("/profile");
    return out;
  });
}

export async function updateProfileAction(input: z.input<typeof uc.ProfileSchema>): Promise<ActionResult> {
  return act(async () => uc.updateProfile(await requireActiveViewer(), input));
}

export async function sendPhoneOtpAction(phone: string): Promise<ActionResult<{ sandboxCode?: string }>> {
  return act(async () => uc.sendPhoneOtp(await requireActiveViewer(), phone));
}

export async function verifyPhoneOtpAction(phone: string, code: string): Promise<ActionResult> {
  return act(async () => uc.verifyPhoneOtp(await requireActiveViewer(), phone, code));
}

export async function requestIdentityAction(): Promise<ActionResult> {
  return act(async () => uc.requestIdentity(await requireActiveViewer()));
}

export async function saveBusinessAction(input: z.input<typeof uc.BusinessSchema>): Promise<ActionResult> {
  return act(async () => uc.saveBusiness(await requireActiveViewer(), input));
}

export async function requestDeletionAction(): Promise<ActionResult> {
  return act(async () => uc.requestDeletion(await requireViewer()));
}
