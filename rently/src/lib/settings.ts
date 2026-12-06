import "server-only";
import { cache } from "react";
import { createAdminClient } from "@/lib/supabase/admin";
import { DEFAULT_RISK_POLICY, type RiskPolicy } from "@/lib/domain/risk";

export interface PlatformSettings {
  commissionPercent: number;
  serviceFeePercent: number;
  requireListingReview: boolean;
  maxOpenRequestsPerRenter: number;
  launchMessage: string;
  riskPolicy: RiskPolicy;
}

export const getSettings = cache(async (): Promise<PlatformSettings> => {
  const { data } = await createAdminClient().from("platform_settings").select("key, value");
  const m = new Map((data ?? []).map((r: { key: string; value: unknown }) => [r.key, r.value]));
  const num = (k: string, d: number) => {
    const v = Number(m.get(k));
    return Number.isFinite(v) ? v : d;
  };
  return {
    commissionPercent: num("commission_percent", 10),
    serviceFeePercent: num("service_fee_percent", 5),
    requireListingReview: m.get("require_listing_review") !== false,
    maxOpenRequestsPerRenter: num("max_open_requests_per_renter", 5),
    launchMessage: (m.get("launch_message") as string) ?? "Rently is currently available in selected Chennai neighbourhoods.",
    riskPolicy: (m.get("risk_policy") as RiskPolicy) ?? DEFAULT_RISK_POLICY,
  };
});
