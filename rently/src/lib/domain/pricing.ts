export type RentalUnit = "hour" | "day" | "week" | "month";
export type FulfilmentMethod = "renter_pickup" | "owner_delivery" | "platform_delivery" | "partner_delivery";
export type CleaningResponsibility = "owner" | "renter" | "platform_partner";

export const UNIT_HOURS: Record<RentalUnit, number> = { hour: 1, day: 24, week: 24 * 7, month: 24 * 30 };
export const UNIT_LABEL: Record<RentalUnit, string> = { hour: "hour", day: "day", week: "week", month: "month" };

export interface PricedProduct {
  price_hour_paise: number | null;
  price_day_paise: number | null;
  price_week_paise: number | null;
  price_month_paise: number | null;
  min_duration_hours: number;
  max_duration_hours: number;
  security_deposit_paise: number;
  delivery_fee_paise: number;
  cleaning_fee_paise: number;
  cleaning_responsibility: CleaningResponsibility;
  fulfilment_options: string[];
}

export interface FeeSettings {
  commissionPercent: number;
  serviceFeePercent: number;
}

export interface QuoteLine {
  key: "rental" | "service_fee" | "delivery_fee" | "cleaning_fee" | "deposit";
  label: string;
  amountPaise: number;
  refundable?: boolean;
}

export interface Quote {
  unit: RentalUnit;
  units: number;
  unitPricePaise: number;
  durationHours: number;
  rentalPaise: number;
  serviceFeePaise: number;
  deliveryFeePaise: number;
  cleaningFeePaise: number;
  depositPaise: number;
  /** Charges excluding the refundable deposit. */
  chargesPaise: number;
  totalPayablePaise: number;
  platformCommissionPaise: number;
  ownerPayoutPaise: number;
  /** Commission + service fee (+ platform delivery). Deposits are never revenue. */
  platformRevenuePaise: number;
  lines: QuoteLine[];
}

export class PricingError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PricingError";
  }
}

export function unitPrice(product: PricedProduct, unit: RentalUnit): number | null {
  const map: Record<RentalUnit, number | null> = {
    hour: product.price_hour_paise,
    day: product.price_day_paise,
    week: product.price_week_paise,
    month: product.price_month_paise,
  };
  const v = map[unit];
  return v && v > 0 ? v : null;
}

export function durationHours(start: Date, end: Date): number {
  const ms = end.getTime() - start.getTime();
  return ms / 3_600_000;
}

/** Picks the cheapest available pricing unit for the requested duration (units are rounded up). */
export function bestUnitPrice(product: PricedProduct, hours: number) {
  const options = (Object.keys(UNIT_HOURS) as RentalUnit[])
    .map((unit) => {
      const price = unitPrice(product, unit);
      if (!price) return null;
      const units = Math.max(1, Math.ceil(hours / UNIT_HOURS[unit] - 1e-9));
      return { unit, units, unitPricePaise: price, rentalPaise: units * price };
    })
    .filter((o): o is NonNullable<typeof o> => o !== null);
  if (options.length === 0) throw new PricingError("This listing has no rental price configured.");
  return options.reduce((best, o) => (o.rentalPaise < best.rentalPaise ? o : best));
}

export function calculateQuote(
  product: PricedProduct,
  start: Date,
  end: Date,
  fulfilment: FulfilmentMethod,
  fees: FeeSettings,
): Quote {
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) throw new PricingError("Choose valid dates.");
  const hours = durationHours(start, end);
  if (hours <= 0) throw new PricingError("The end time must be after the start time.");
  if (hours < product.min_duration_hours) {
    throw new PricingError(`Minimum rental is ${formatHours(product.min_duration_hours)}.`);
  }
  if (hours > product.max_duration_hours) {
    throw new PricingError(`Maximum rental is ${formatHours(product.max_duration_hours)}.`);
  }
  if (!product.fulfilment_options.includes(fulfilment)) {
    throw new PricingError("That pickup or delivery option is not offered for this item.");
  }

  const best = bestUnitPrice(product, hours);
  const rentalPaise = best.rentalPaise;
  const serviceFeePaise = Math.round((rentalPaise * fees.serviceFeePercent) / 100);
  const deliveryFeePaise = fulfilment === "renter_pickup" ? 0 : product.delivery_fee_paise;
  const cleaningFeePaise = product.cleaning_responsibility === "renter" ? 0 : product.cleaning_fee_paise;
  const depositPaise = product.security_deposit_paise;
  const chargesPaise = rentalPaise + serviceFeePaise + deliveryFeePaise + cleaningFeePaise;
  const platformCommissionPaise = Math.round((rentalPaise * fees.commissionPercent) / 100);

  const ownerDelivery = fulfilment === "owner_delivery" ? deliveryFeePaise : 0;
  const ownerCleaning = product.cleaning_responsibility === "owner" ? cleaningFeePaise : 0;
  const ownerPayoutPaise = rentalPaise - platformCommissionPaise + ownerDelivery + ownerCleaning;
  const platformDelivery = fulfilment === "platform_delivery" ? deliveryFeePaise : 0;
  const platformRevenuePaise = platformCommissionPaise + serviceFeePaise + platformDelivery;

  const lines: QuoteLine[] = [
    {
      key: "rental",
      label: `${best.units} ${UNIT_LABEL[best.unit]}${best.units > 1 ? "s" : ""} x ${formatINR(best.unitPricePaise)}`,
      amountPaise: rentalPaise,
    },
    { key: "service_fee", label: `Service fee (${fees.serviceFeePercent}%)`, amountPaise: serviceFeePaise },
  ];
  if (deliveryFeePaise > 0) lines.push({ key: "delivery_fee", label: "Delivery", amountPaise: deliveryFeePaise });
  if (cleaningFeePaise > 0) lines.push({ key: "cleaning_fee", label: "Cleaning", amountPaise: cleaningFeePaise });
  if (depositPaise > 0) {
    lines.push({ key: "deposit", label: "Refundable security deposit", amountPaise: depositPaise, refundable: true });
  }

  return {
    unit: best.unit,
    units: best.units,
    unitPricePaise: best.unitPricePaise,
    durationHours: hours,
    rentalPaise,
    serviceFeePaise,
    deliveryFeePaise,
    cleaningFeePaise,
    depositPaise,
    chargesPaise,
    totalPayablePaise: chargesPaise + depositPaise,
    platformCommissionPaise,
    ownerPayoutPaise,
    platformRevenuePaise,
    lines,
  };
}

export function formatHours(h: number): string {
  if (h % 24 === 0) {
    const d = h / 24;
    return `${d} day${d === 1 ? "" : "s"}`;
  }
  return `${h} hour${h === 1 ? "" : "s"}`;
}

const inr = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2, minimumFractionDigits: 0 });

export function formatINR(paise: number | null | undefined): string {
  if (paise === null || paise === undefined) return "-";
  return inr.format(paise / 100).replace(/\.00$/, "");
}

/** Converts a rupee amount entered by a user into integer paise. */
export function rupeesToPaise(value: string | number | null | undefined): number | null {
  if (value === null || value === undefined || value === "") return null;
  const n = typeof value === "number" ? value : Number(String(value).replace(/[,\s₹]/g, ""));
  if (!Number.isFinite(n) || n < 0) return null;
  return Math.round(n * 100);
}

export function paiseToRupees(paise: number | null | undefined): string {
  if (paise === null || paise === undefined) return "";
  return String(paise / 100);
}

/** Late fee for a return after the agreed end time (grace period in hours). */
export function lateFee(endAt: Date, returnedAt: Date, perDayPaise: number, graceHours = 1): number {
  const lateHours = durationHours(endAt, returnedAt) - graceHours;
  if (lateHours <= 0 || perDayPaise <= 0) return 0;
  return Math.ceil(lateHours / 24) * perDayPaise;
}

/** Cancellation refund of rental charges (deposit is always refunded in full on cancellation). */
export function cancellationRefundPercent(policy: "flexible" | "moderate" | "strict", hoursBeforeStart: number): number {
  if (policy === "flexible") return hoursBeforeStart >= 24 ? 100 : 50;
  if (policy === "moderate") return hoursBeforeStart >= 72 ? 100 : hoursBeforeStart >= 24 ? 50 : 0;
  return hoursBeforeStart >= 168 ? 50 : 0;
}

export const CANCELLATION_COPY: Record<"flexible" | "moderate" | "strict", string> = {
  flexible: "Full refund of rental charges up to 24 hours before start, 50% after that.",
  moderate: "Full refund up to 3 days before start, 50% up to 24 hours before, none after.",
  strict: "50% refund up to 7 days before start, none after.",
};
