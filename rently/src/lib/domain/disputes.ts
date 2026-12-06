export const CLAIM_TYPES = [
  "wear_and_tear",
  "pre_existing",
  "accidental_damage",
  "negligence",
  "missing_accessory",
  "non_return",
  "theft",
] as const;
export type ClaimType = (typeof CLAIM_TYPES)[number];

export const CLAIM_TYPE_LABEL: Record<ClaimType, string> = {
  wear_and_tear: "Normal wear and tear",
  pre_existing: "Pre-existing damage",
  accidental_damage: "Accidental damage",
  negligence: "Negligence",
  missing_accessory: "Missing accessory",
  non_return: "Item not returned",
  theft: "Theft",
};

/** Wear and tear and pre-existing damage are never chargeable to the renter. */
export function isChargeable(type: ClaimType): boolean {
  return type !== "wear_and_tear" && type !== "pre_existing";
}

export interface DepositSettlement {
  depositPaise: number;
  deductionPaise: number;
  refundPaise: number;
  /** Approved damages beyond the deposit; collected separately, never auto-charged. */
  shortfallPaise: number;
}

/**
 * Splits the held deposit into refund and deduction. The deduction is only ever an amount the renter
 * agreed to or an admin decided; owners can never set it unilaterally.
 */
export function settleDeposit(depositPaise: number, approvedDamagePaise: number): DepositSettlement {
  if (depositPaise < 0 || approvedDamagePaise < 0) throw new Error("Amounts must be non-negative.");
  const deductionPaise = Math.min(depositPaise, approvedDamagePaise);
  return {
    depositPaise,
    deductionPaise,
    refundPaise: depositPaise - deductionPaise,
    shortfallPaise: approvedDamagePaise - deductionPaise,
  };
}

export type ResolutionPath = "agreed" | "admin_decision";

export function validateResolution(input: {
  claimType: ClaimType;
  claimedPaise: number;
  resolutionPaise: number;
  path: ResolutionPath;
  renterResponse: "accept" | "contest" | null;
}): string | null {
  if (input.resolutionPaise < 0) return "Resolution amount cannot be negative.";
  if (input.resolutionPaise > input.claimedPaise) return "Resolution cannot exceed the amount claimed.";
  if (!isChargeable(input.claimType) && input.resolutionPaise > 0) {
    return "Wear and tear or pre-existing damage cannot be charged to the renter.";
  }
  if (input.path === "agreed" && input.renterResponse !== "accept") {
    return "An agreed resolution requires the renter to accept the claim.";
  }
  return null;
}
