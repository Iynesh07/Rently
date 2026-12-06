import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

export async function audit(actorId: string | null, action: string, entityType: string, entityId: string | null, metadata: Record<string, unknown> = {}) {
  const { error } = await createAdminClient()
    .from("audit_logs")
    .insert({ actor_id: actorId, action, entity_type: entityType, entity_id: entityId, metadata });
  if (error) console.error("[audit] failed to write audit log", action, error.message);
}

export async function trackEvent(
  eventType: "search" | "product_view" | "booking_request" | "listing_created" | "listing_published",
  data: { userId?: string | null; productId?: string | null; localityId?: string | null; metadata?: Record<string, unknown> },
) {
  await createAdminClient()
    .from("analytics_events")
    .insert({
      event_type: eventType,
      user_id: data.userId ?? null,
      product_id: data.productId ?? null,
      locality_id: data.localityId ?? null,
      metadata: data.metadata ?? {},
    });
}
