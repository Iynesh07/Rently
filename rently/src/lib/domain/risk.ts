export interface RiskTier {
  id: string;
  label: string;
  max_item_value_paise: number;
  description: string;
}

export interface RiskPolicy {
  tiers: RiskTier[];
  established_min_completed: number;
  established_min_rating: number;
  identity_required_above_paise: number;
  unresolved_dispute_requires_review: boolean;
}

export interface RenterSignals {
  emailVerified: boolean;
  phoneVerified: boolean;
  identityVerified: boolean;
  completedRentals: number;
  avgRenterRating: number | null;
  unresolvedDisputes: number;
  accountStatus: "active" | "suspended" | "deleted";
}

export interface EligibilityDecision {
  outcome: "allowed" | "manual_review" | "blocked";
  tier: RiskTier;
  itemValuePaise: number;
  /** Plain-language reasons shown to the renter. Never an opaque score. */
  reasons: string[];
  howToImprove: string[];
}

export const DEFAULT_RISK_POLICY: RiskPolicy = {
  tiers: [
    { id: "new", label: "New account", max_item_value_paise: 500000, description: "Unverified accounts can rent items valued up to Rs 5,000." },
    { id: "verified", label: "Verified", max_item_value_paise: 2500000, description: "Email and phone verified accounts can rent items valued up to Rs 25,000." },
    { id: "established", label: "Established renter", max_item_value_paise: 10000000, description: "3+ completed rentals with a 4+ average renter rating." },
  ],
  established_min_completed: 3,
  established_min_rating: 4,
  identity_required_above_paise: 2500000,
  unresolved_dispute_requires_review: true,
};

export function tierFor(signals: RenterSignals, policy: RiskPolicy): RiskTier {
  const byId = (id: string) => policy.tiers.find((t) => t.id === id) ?? policy.tiers[0];
  const verified = signals.emailVerified && signals.phoneVerified;
  if (
    verified &&
    signals.completedRentals >= policy.established_min_completed &&
    (signals.avgRenterRating ?? 0) >= policy.established_min_rating
  ) {
    return byId("established");
  }
  if (verified) return byId("verified");
  return byId("new");
}

/**
 * Transparent, rule-based rental eligibility. Consequential outcomes are explained and
 * routed to a human (manual review) rather than silently refused.
 */
export function evaluateEligibility(signals: RenterSignals, itemValuePaise: number, policy: RiskPolicy = DEFAULT_RISK_POLICY): EligibilityDecision {
  const tier = tierFor(signals, policy);
  const reasons: string[] = [];
  const howToImprove: string[] = [];

  if (signals.accountStatus !== "active") {
    return {
      outcome: "blocked",
      tier,
      itemValuePaise,
      reasons: ["Your account is not active. Contact support to appeal."],
      howToImprove: [],
    };
  }

  let outcome: EligibilityDecision["outcome"] = "allowed";

  if (signals.unresolvedDisputes > 0 && policy.unresolved_dispute_requires_review) {
    outcome = "manual_review";
    reasons.push("You have an unresolved dispute, so new requests are reviewed by our team first.");
  }

  if (itemValuePaise > tier.max_item_value_paise) {
    outcome = "manual_review";
    reasons.push(`This item's declared value is above the limit for your current level (${tier.label}).`);
    if (!signals.emailVerified) howToImprove.push("Verify your email address.");
    if (!signals.phoneVerified) howToImprove.push("Verify your mobile number.");
    if (signals.completedRentals < policy.established_min_completed) {
      howToImprove.push(`Complete ${policy.established_min_completed - signals.completedRentals} more rental(s) with good reviews.`);
    }
  }

  if (itemValuePaise > policy.identity_required_above_paise && !signals.identityVerified) {
    outcome = "manual_review";
    reasons.push("High-value items need an identity check before the first rental.");
    howToImprove.push("Complete identity verification from your profile.");
  }

  return { outcome, tier, itemValuePaise, reasons, howToImprove };
}
