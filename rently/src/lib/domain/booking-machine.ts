export const BOOKING_STATUSES = [
  "DRAFT",
  "REQUESTED",
  "OWNER_ACCEPTED",
  "PAYMENT_PENDING",
  "CONFIRMED",
  "HANDOVER_PENDING",
  "ACTIVE",
  "RETURN_REQUESTED",
  "RETURN_INSPECTION",
  "COMPLETED",
  "DISPUTE_OPEN",
  "CANCELLED",
  "REFUND_PENDING",
  "REFUNDED",
] as const;

export type BookingStatus = (typeof BOOKING_STATUSES)[number];
export type BookingActor = "owner" | "renter" | "admin" | "system";

/** Statuses that hold the product's calendar (mirrors the DB exclusion constraint). */
export const RESERVING_STATUSES: readonly BookingStatus[] = [
  "OWNER_ACCEPTED",
  "PAYMENT_PENDING",
  "CONFIRMED",
  "HANDOVER_PENDING",
  "ACTIVE",
  "RETURN_REQUESTED",
  "RETURN_INSPECTION",
  "DISPUTE_OPEN",
];

export const TERMINAL_STATUSES: readonly BookingStatus[] = ["COMPLETED", "CANCELLED", "REFUNDED"];

type Rule = { to: BookingStatus; actors: readonly BookingActor[] };

// Must stay in sync with public.booking_transition_allowed() in the database.
const TRANSITIONS: Record<BookingStatus, readonly Rule[]> = {
  DRAFT: [
    { to: "REQUESTED", actors: ["renter"] },
    { to: "CANCELLED", actors: ["renter", "system"] },
  ],
  REQUESTED: [
    { to: "OWNER_ACCEPTED", actors: ["owner"] },
    { to: "CANCELLED", actors: ["owner", "renter", "admin", "system"] },
  ],
  OWNER_ACCEPTED: [
    { to: "PAYMENT_PENDING", actors: ["renter"] },
    { to: "CANCELLED", actors: ["owner", "renter", "admin", "system"] },
  ],
  PAYMENT_PENDING: [
    { to: "CONFIRMED", actors: ["system"] },
    { to: "CANCELLED", actors: ["renter", "admin", "system"] },
  ],
  CONFIRMED: [
    { to: "HANDOVER_PENDING", actors: ["owner", "renter"] },
    { to: "REFUND_PENDING", actors: ["owner", "renter", "admin"] },
  ],
  HANDOVER_PENDING: [
    { to: "ACTIVE", actors: ["system"] },
    { to: "REFUND_PENDING", actors: ["admin"] },
  ],
  ACTIVE: [
    { to: "RETURN_REQUESTED", actors: ["renter", "owner"] },
    { to: "DISPUTE_OPEN", actors: ["owner", "admin"] },
  ],
  RETURN_REQUESTED: [
    { to: "RETURN_INSPECTION", actors: ["owner", "system"] },
    { to: "DISPUTE_OPEN", actors: ["owner", "admin"] },
  ],
  RETURN_INSPECTION: [
    { to: "COMPLETED", actors: ["owner", "system"] },
    { to: "DISPUTE_OPEN", actors: ["owner"] },
  ],
  DISPUTE_OPEN: [{ to: "COMPLETED", actors: ["admin", "system"] }],
  COMPLETED: [],
  CANCELLED: [],
  REFUND_PENDING: [{ to: "REFUNDED", actors: ["system"] }],
  REFUNDED: [],
};

export function allowedTransitions(from: BookingStatus, actor?: BookingActor): BookingStatus[] {
  return TRANSITIONS[from].filter((r) => !actor || r.actors.includes(actor)).map((r) => r.to);
}

export function canTransition(from: BookingStatus, to: BookingStatus, actor: BookingActor): boolean {
  return TRANSITIONS[from].some((r) => r.to === to && r.actors.includes(actor));
}

export class InvalidTransitionError extends Error {
  constructor(
    public readonly from: BookingStatus,
    public readonly to: BookingStatus,
    public readonly actor: BookingActor,
  ) {
    super(`A ${actor} cannot move a booking from ${from} to ${to}.`);
    this.name = "InvalidTransitionError";
  }
}

export function assertTransition(from: BookingStatus, to: BookingStatus, actor: BookingActor): void {
  if (!canTransition(from, to, actor)) throw new InvalidTransitionError(from, to, actor);
}

export function actorFor(booking: { owner_id: string; renter_id: string }, userId: string): "owner" | "renter" | null {
  if (booking.owner_id === userId) return "owner";
  if (booking.renter_id === userId) return "renter";
  return null;
}

export const STATUS_LABEL: Record<BookingStatus, string> = {
  DRAFT: "Draft",
  REQUESTED: "Requested",
  OWNER_ACCEPTED: "Accepted - awaiting payment",
  PAYMENT_PENDING: "Payment pending",
  CONFIRMED: "Confirmed",
  HANDOVER_PENDING: "Handover in progress",
  ACTIVE: "Active rental",
  RETURN_REQUESTED: "Return requested",
  RETURN_INSPECTION: "Return inspection",
  COMPLETED: "Completed",
  DISPUTE_OPEN: "Dispute open",
  CANCELLED: "Cancelled",
  REFUND_PENDING: "Refund pending",
  REFUNDED: "Refunded",
};

export type StatusTone = "neutral" | "progress" | "success" | "warning" | "danger";
export const STATUS_TONE: Record<BookingStatus, StatusTone> = {
  DRAFT: "neutral",
  REQUESTED: "warning",
  OWNER_ACCEPTED: "progress",
  PAYMENT_PENDING: "warning",
  CONFIRMED: "progress",
  HANDOVER_PENDING: "progress",
  ACTIVE: "success",
  RETURN_REQUESTED: "progress",
  RETURN_INSPECTION: "progress",
  COMPLETED: "success",
  DISPUTE_OPEN: "danger",
  CANCELLED: "neutral",
  REFUND_PENDING: "warning",
  REFUNDED: "neutral",
};

/** Ordered milestones shown on the booking timeline. */
export const LIFECYCLE_STEPS: { status: BookingStatus; label: string }[] = [
  { status: "REQUESTED", label: "Requested" },
  { status: "OWNER_ACCEPTED", label: "Accepted" },
  { status: "CONFIRMED", label: "Paid" },
  { status: "ACTIVE", label: "Handed over" },
  { status: "RETURN_REQUESTED", label: "Returned" },
  { status: "COMPLETED", label: "Completed" },
];

const ORDER: BookingStatus[] = [
  "DRAFT",
  "REQUESTED",
  "OWNER_ACCEPTED",
  "PAYMENT_PENDING",
  "CONFIRMED",
  "HANDOVER_PENDING",
  "ACTIVE",
  "RETURN_REQUESTED",
  "RETURN_INSPECTION",
  "DISPUTE_OPEN",
  "COMPLETED",
];

export function lifecycleIndex(status: BookingStatus): number {
  return ORDER.indexOf(status);
}
