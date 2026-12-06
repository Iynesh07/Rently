import type { BookingStatus } from "@/lib/domain/booking-machine";
import type { CleaningResponsibility, RentalUnit } from "@/lib/domain/pricing";

export type ProductStatus = "draft" | "pending_review" | "changes_requested" | "published" | "paused" | "rejected" | "archived";
export type ProductCondition = "new" | "like_new" | "good" | "fair" | "worn";

export const CONDITION_LABEL: Record<ProductCondition, string> = {
  new: "New",
  like_new: "Like new",
  good: "Good",
  fair: "Fair",
  worn: "Well used",
};

export interface ProductRow {
  id: string;
  owner_id: string;
  business_id: string | null;
  category_id: string | null;
  name: string;
  description: string;
  brand: string | null;
  model: string | null;
  condition: ProductCondition | null;
  product_age_months: number | null;
  original_value_paise: number | null;
  estimated_value_paise: number | null;
  rental_price_paise: number | null;
  rental_unit: RentalUnit;
  price_hour_paise: number | null;
  price_day_paise: number | null;
  price_week_paise: number | null;
  price_month_paise: number | null;
  min_duration_hours: number;
  max_duration_hours: number;
  security_deposit_paise: number;
  late_fee_per_day_paise: number;
  cleaning_fee_paise: number;
  cleaning_responsibility: CleaningResponsibility;
  fulfilment_options: string[];
  delivery_fee_paise: number;
  cancellation_policy: "flexible" | "moderate" | "strict";
  accessories: string[];
  existing_damage: string | null;
  status: ProductStatus;
  moderation_note: string | null;
  location_id: string | null;
  locality_id: string | null;
  ai_assisted: boolean;
  ai_fields_confirmed_at: string | null;
  wizard_step: number;
  published_at: string | null;
  view_count: number;
  created_at: string;
  updated_at: string;
}

export interface CategoryRow {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  icon: string | null;
  is_active: boolean;
  requires_admin_enablement: boolean;
  regulatory_notes: string | null;
  schema_definition: unknown;
  pricing_units: RentalUnit[];
  damage_policy: Record<string, string | number>;
  cleaning_supported: boolean;
  high_value_threshold_paise: number;
  display_order: number;
}

export interface MediaRow {
  id: string;
  product_id: string;
  media_type: "image" | "video" | "spin360_frame" | "model3d";
  source_type: "original_photo" | "owner_video" | "template_video" | "ai_enhanced" | "spin360_capture";
  storage_bucket: string | null;
  storage_path: string | null;
  media_url: string;
  thumbnail_url: string | null;
  caption: string | null;
  display_order: number;
}

export interface BookingRow {
  id: string;
  product_id: string;
  owner_id: string;
  renter_id: string;
  start_at: string;
  end_at: string;
  rental_unit: RentalUnit;
  rental_units: number;
  rental_amount_paise: number;
  deposit_amount_paise: number;
  delivery_fee_paise: number;
  cleaning_fee_paise: number;
  service_fee_paise: number;
  platform_fee_paise: number;
  owner_payout_paise: number;
  total_amount_paise: number;
  fulfilment_method: string;
  cleaning_responsibility: string;
  booking_status: BookingStatus;
  price_snapshot: Record<string, unknown>;
  renter_note: string | null;
  cancellation_reason: string | null;
  cancelled_by: string | null;
  risk_assessment: Record<string, unknown>;
  requires_manual_review: boolean;
  manual_review_status: "pending" | "approved" | "declined" | null;
  accepted_at: string | null;
  confirmed_at: string | null;
  started_at: string | null;
  return_requested_at: string | null;
  completed_at: string | null;
  created_at: string;
}

export interface PaymentRow {
  id: string;
  booking_id: string;
  provider: string;
  is_sandbox: boolean;
  provider_order_id: string | null;
  provider_transaction_id: string | null;
  provider_refund_id: string | null;
  amount_paise: number;
  payment_type: "rental" | "deposit" | "refund" | "deposit_refund" | "deposit_deduction" | "payout";
  payment_status: string;
  created_at: string;
}

export interface LocalityRow {
  id: string;
  name: string;
  slug: string;
  city: string;
  pincodes: string[];
  radius_km: number;
  is_enabled: boolean;
  lat: number;
  lng: number;
}

export interface SearchResult {
  id: string;
  name: string;
  brand: string | null;
  model: string | null;
  category_slug: string;
  category_name: string;
  rental_price_paise: number;
  rental_unit: RentalUnit;
  security_deposit_paise: number;
  condition: ProductCondition | null;
  locality_name: string;
  distance_km: number | null;
  owner_id: string;
  owner_name: string | null;
  owner_rating: number | null;
  owner_review_count: number;
  product_rating: number | null;
  product_review_count: number;
  completed_rentals: number;
  primary_image_url: string | null;
  has_video: boolean;
  has_spin360: boolean;
  fulfilment_options: string[];
  published_at: string;
  total_count: number;
}

export interface PublicProfile {
  id: string;
  display_name: string;
  avatar_url: string | null;
  bio: string | null;
  account_type: "individual" | "business";
  email_verified: boolean;
  phone_verified: boolean;
  identity_verified: boolean;
  member_since: string;
  home_locality: string | null;
  business_name: string | null;
  business_verified: boolean | null;
}
