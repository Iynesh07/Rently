import { describe, expect, it } from "vitest";
import { evaluateEligibility, DEFAULT_RISK_POLICY, type RenterSignals } from "@/lib/domain/risk";
import { checkReviewPermission, overallFromCriteria } from "@/lib/domain/reviews";
import { settleDeposit, validateResolution } from "@/lib/domain/disputes";
import { maskContactDetails } from "@/lib/domain/contact-privacy";
import { validateUpload } from "@/lib/domain/uploads";
import { approximate, haversineKm } from "@/lib/domain/geo";
import { listingReadiness } from "@/lib/domain/listing";
import { CategorySchemaDefinition, validateAttributes } from "@/lib/domain/categories";

const base: RenterSignals = { emailVerified: true, phoneVerified: true, identityVerified: false, completedRentals: 0, avgRenterRating: null, unresolvedDisputes: 0, accountStatus: "active" };

describe("risk-based eligibility", () => {
  it("limits new accounts and explains how to improve", () => {
    const d = evaluateEligibility({ ...base, phoneVerified: false }, 800_000);
    expect(d.tier.id).toBe("new");
    expect(d.outcome).toBe("manual_review");
    expect(d.howToImprove).toContain("Verify your mobile number.");
  });
  it("allows verified renters within their limit", () => {
    expect(evaluateEligibility(base, 1_000_000).outcome).toBe("allowed");
  });
  it("promotes established renters", () => {
    const d = evaluateEligibility({ ...base, completedRentals: 4, avgRenterRating: 4.6, identityVerified: true }, 6_000_000);
    expect(d.tier.id).toBe("established");
    expect(d.outcome).toBe("allowed");
  });
  it("routes unresolved disputes to human review, never auto-blocks", () => {
    const d = evaluateEligibility({ ...base, unresolvedDisputes: 1 }, 100_000);
    expect(d.outcome).toBe("manual_review");
    expect(d.reasons.length).toBeGreaterThan(0);
  });
  it("blocks suspended accounts with an appeal path", () => {
    const d = evaluateEligibility({ ...base, accountStatus: "suspended" }, 100, DEFAULT_RISK_POLICY);
    expect(d.outcome).toBe("blocked");
    expect(d.reasons[0]).toMatch(/appeal/i);
  });
});

describe("review permissions", () => {
  const b = { id: "b", owner_id: "o", renter_id: "r", product_id: "p", booking_status: "COMPLETED" as const };
  it("only allows reviews on completed bookings", () => {
    expect(checkReviewPermission({ ...b, booking_status: "ACTIVE" }, "r", "product", []).ok).toBe(false);
  });
  it("routes each review type to the right party", () => {
    expect(checkReviewPermission(b, "o", "owner_to_renter", [])).toEqual({ ok: true, revieweeId: "r" });
    expect(checkReviewPermission(b, "r", "renter_to_owner", [])).toEqual({ ok: true, revieweeId: "o" });
    expect(checkReviewPermission(b, "r", "product", [])).toEqual({ ok: true, revieweeId: null });
    expect(checkReviewPermission(b, "o", "product", []).ok).toBe(false);
    expect(checkReviewPermission(b, "x", "renter_to_owner", []).ok).toBe(false);
  });
  it("prevents duplicate reviews", () => {
    expect(checkReviewPermission(b, "r", "product", ["product"]).ok).toBe(false);
  });
  it("derives the overall rating from criteria", () => {
    expect(overallFromCriteria({ a: 5, b: 4 })).toBe(5);
    expect(() => overallFromCriteria({})).toThrow();
  });
});

describe("deposit settlement and disputes", () => {
  it("caps deductions at the deposit and reports any shortfall", () => {
    expect(settleDeposit(500_000, 0)).toEqual({ depositPaise: 500_000, deductionPaise: 0, refundPaise: 500_000, shortfallPaise: 0 });
    expect(settleDeposit(500_000, 200_000).refundPaise).toBe(300_000);
    expect(settleDeposit(500_000, 700_000)).toMatchObject({ deductionPaise: 500_000, refundPaise: 0, shortfallPaise: 200_000 });
  });
  it("never charges wear and tear or pre-existing damage", () => {
    expect(validateResolution({ claimType: "wear_and_tear", claimedPaise: 1000, resolutionPaise: 500, path: "admin_decision", renterResponse: "contest" })).toMatch(/cannot be charged/);
    expect(validateResolution({ claimType: "pre_existing", claimedPaise: 1000, resolutionPaise: 0, path: "admin_decision", renterResponse: "contest" })).toBeNull();
  });
  it("never exceeds the claimed amount", () => {
    expect(validateResolution({ claimType: "accidental_damage", claimedPaise: 1000, resolutionPaise: 1500, path: "admin_decision", renterResponse: null })).toMatch(/exceed/);
  });
  it("requires renter acceptance for agreed resolutions", () => {
    expect(validateResolution({ claimType: "negligence", claimedPaise: 1000, resolutionPaise: 1000, path: "agreed", renterResponse: "contest" })).toMatch(/accept/);
  });
});

describe("privacy helpers", () => {
  it("masks phones, emails and UPI IDs before confirmation", () => {
    const r = maskContactDetails("Call me on 98401 23456 or +91-9840123456, mail a@b.in, pay me@okicici");
    expect(r.masked).toBe(true);
    expect(r.text).not.toMatch(/98401|a@b\.in|okicici/);
  });
  it("snaps public coordinates to a coarse grid", () => {
    const exact = { lat: 12.92487, lng: 80.10013 };
    const approx = approximate(exact);
    expect(haversineKm(exact, approx)).toBeLessThan(0.6);
    expect(approx).not.toEqual(exact);
  });
});

describe("upload validation", () => {
  const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]);
  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
  const exe = new Uint8Array([0x4d, 0x5a, 0x90, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  it("accepts real images by magic bytes", () => {
    expect(validateUpload("product_image", 1000, jpeg)).toMatchObject({ ok: true, mime: "image/jpeg" });
    expect(validateUpload("evidence", 1000, png)).toMatchObject({ ok: true, ext: "png" });
  });
  it("rejects disguised executables and oversize files", () => {
    expect(validateUpload("product_image", 1000, exe).ok).toBe(false);
    expect(validateUpload("product_image", 50 * 1024 * 1024, jpeg).ok).toBe(false);
    expect(validateUpload("product_video", 1000, jpeg).ok).toBe(false);
  });
});

describe("listing readiness and category attributes", () => {
  const schema = CategorySchemaDefinition.parse({ fields: [{ key: "label_size", label: "Labelled size", type: "text", required: true }, { key: "chest", label: "Chest", type: "number" }] });
  it("blocks publishing until AI suggestions are confirmed", () => {
    const issues = listingReadiness({
      name: "Jacket",
      description: "A sturdy textile jacket for city rides, recently cleaned.",
      categoryActive: true,
      condition: "good",
      photoCount: 3,
      hasPrice: true,
      hasLocation: true,
      localityEnabled: true,
      aiAssisted: true,
      aiConfirmed: false,
      schema,
      attributes: { label_size: { status: "ai_suggested", hasValue: true } },
    });
    expect(issues.some((i) => /AI-suggested/.test(i.message))).toBe(true);
  });
  it("validates attributes against the category schema", () => {
    const r = validateAttributes(schema, { label_size: "", chest: "abc", unknown: "x" }, { requireAll: true });
    expect(r.errors.label_size).toBe("Required");
    expect(r.errors.chest).toBeDefined();
    expect("unknown" in r.values).toBe(false);
  });
});
