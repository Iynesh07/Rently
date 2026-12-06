import { describe, expect, it } from "vitest";
import { bestUnitPrice, calculateQuote, cancellationRefundPercent, lateFee, PricingError, rupeesToPaise, type PricedProduct } from "@/lib/domain/pricing";

const product: PricedProduct = {
  price_hour_paise: null,
  price_day_paise: 50_000,
  price_week_paise: 250_000,
  price_month_paise: null,
  min_duration_hours: 24,
  max_duration_hours: 24 * 30,
  security_deposit_paise: 500_000,
  delivery_fee_paise: 10_000,
  cleaning_fee_paise: 15_000,
  cleaning_responsibility: "owner",
  fulfilment_options: ["renter_pickup", "owner_delivery"],
};
const fees = { commissionPercent: 10, serviceFeePercent: 5 };
const start = new Date("2026-12-10T10:00:00+05:30");
const days = (n: number) => new Date(start.getTime() + n * 86_400_000);

describe("pricing", () => {
  it("matches the illustrative commission example (Rs 1,500 rental at 10%)", () => {
    const p = { ...product, price_day_paise: 150_000, price_week_paise: null, cleaning_fee_paise: 0, security_deposit_paise: 0 };
    const q = calculateQuote(p, start, days(1), "renter_pickup", fees);
    expect(q.rentalPaise).toBe(150_000);
    expect(q.platformCommissionPaise).toBe(15_000);
    expect(q.ownerPayoutPaise).toBe(135_000);
  });

  it("itemises every component and keeps the deposit separate from charges", () => {
    const q = calculateQuote(product, start, days(3), "owner_delivery", fees);
    expect(q.rentalPaise).toBe(150_000);
    expect(q.serviceFeePaise).toBe(7_500);
    expect(q.deliveryFeePaise).toBe(10_000);
    expect(q.cleaningFeePaise).toBe(15_000);
    expect(q.chargesPaise).toBe(182_500);
    expect(q.depositPaise).toBe(500_000);
    expect(q.totalPayablePaise).toBe(682_500);
    expect(q.lines.find((l) => l.key === "deposit")?.refundable).toBe(true);
  });

  it("never counts the deposit as platform revenue", () => {
    const q = calculateQuote(product, start, days(3), "renter_pickup", fees);
    expect(q.platformRevenuePaise).toBe(q.platformCommissionPaise + q.serviceFeePaise);
    expect(q.platformRevenuePaise).toBeLessThan(q.depositPaise);
  });

  it("chooses the cheaper weekly rate when it beats daily", () => {
    const best = bestUnitPrice(product, 24 * 6);
    expect(best.unit).toBe("week");
    expect(best.rentalPaise).toBe(250_000);
  });

  it("rounds partial units up", () => {
    const q = calculateQuote(product, start, new Date(days(1).getTime() + 3_600_000), "renter_pickup", fees);
    expect(q.units).toBe(2);
  });

  it("enforces minimum and maximum duration", () => {
    expect(() => calculateQuote(product, start, new Date(start.getTime() + 3_600_000), "renter_pickup", fees)).toThrow(PricingError);
    expect(() => calculateQuote(product, start, days(40), "renter_pickup", fees)).toThrow(PricingError);
  });

  it("rejects fulfilment options the owner does not offer", () => {
    expect(() => calculateQuote(product, start, days(2), "platform_delivery", fees)).toThrow(PricingError);
  });

  it("charges no cleaning fee when the renter cleans", () => {
    const q = calculateQuote({ ...product, cleaning_responsibility: "renter" }, start, days(2), "renter_pickup", fees);
    expect(q.cleaningFeePaise).toBe(0);
  });

  it("calculates transparent late fees with a grace period", () => {
    expect(lateFee(start, new Date(start.getTime() + 30 * 60_000), 20_000)).toBe(0);
    expect(lateFee(start, new Date(start.getTime() + 5 * 3_600_000), 20_000)).toBe(20_000);
    expect(lateFee(start, days(2), 20_000)).toBe(40_000);
  });

  it("applies cancellation policies", () => {
    expect(cancellationRefundPercent("flexible", 30)).toBe(100);
    expect(cancellationRefundPercent("moderate", 48)).toBe(50);
    expect(cancellationRefundPercent("strict", 10)).toBe(0);
  });

  it("parses rupee input to integer paise", () => {
    expect(rupeesToPaise("1,500")).toBe(150_000);
    expect(rupeesToPaise("99.5")).toBe(9_950);
    expect(rupeesToPaise("-3")).toBeNull();
    expect(rupeesToPaise("")).toBeNull();
  });
});
