import { describe, expect, it } from "vitest";
import { allowedTransitions, assertTransition, canTransition, InvalidTransitionError, RESERVING_STATUSES } from "@/lib/domain/booking-machine";

describe("booking state machine", () => {
  it("lets only the owner accept a request", () => {
    expect(canTransition("REQUESTED", "OWNER_ACCEPTED", "owner")).toBe(true);
    expect(canTransition("REQUESTED", "OWNER_ACCEPTED", "renter")).toBe(false);
    expect(canTransition("REQUESTED", "OWNER_ACCEPTED", "admin")).toBe(false);
  });

  it("confirms a booking only via the payment system", () => {
    expect(canTransition("PAYMENT_PENDING", "CONFIRMED", "system")).toBe(true);
    expect(canTransition("PAYMENT_PENDING", "CONFIRMED", "renter")).toBe(false);
    expect(canTransition("PAYMENT_PENDING", "CONFIRMED", "owner")).toBe(false);
  });

  it("starts a rental only after both handovers (system transition)", () => {
    expect(canTransition("HANDOVER_PENDING", "ACTIVE", "system")).toBe(true);
    expect(canTransition("HANDOVER_PENDING", "ACTIVE", "owner")).toBe(false);
  });

  it("never lets the owner close a dispute", () => {
    expect(canTransition("DISPUTE_OPEN", "COMPLETED", "owner")).toBe(false);
    expect(canTransition("DISPUTE_OPEN", "COMPLETED", "admin")).toBe(true);
  });

  it("rejects skipping steps", () => {
    expect(() => assertTransition("REQUESTED", "ACTIVE", "owner")).toThrow(InvalidTransitionError);
    expect(() => assertTransition("ACTIVE", "COMPLETED", "owner")).toThrow(InvalidTransitionError);
    expect(() => assertTransition("COMPLETED", "CANCELLED", "admin")).toThrow(InvalidTransitionError);
  });

  it("has terminal states with no exits", () => {
    expect(allowedTransitions("COMPLETED")).toEqual([]);
    expect(allowedTransitions("CANCELLED")).toEqual([]);
    expect(allowedTransitions("REFUNDED")).toEqual([]);
  });

  it("does not reserve the calendar for unaccepted requests", () => {
    expect(RESERVING_STATUSES).not.toContain("REQUESTED");
    expect(RESERVING_STATUSES).toContain("OWNER_ACCEPTED");
    expect(RESERVING_STATUSES).toContain("ACTIVE");
  });
});
