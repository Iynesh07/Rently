import { ZodError } from "zod";

export type ActionResult<T = void> = { ok: true; data?: T; message?: string } | { ok: false; error: string; fieldErrors?: Record<string, string> };

const KNOWN = new Set(["AuthorizationError", "RateLimitError", "PricingError", "InvalidTransitionError", "DomainError"]);

export class DomainError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DomainError";
  }
}

/** Converts thrown errors into user-safe messages. Unknown errors are logged, not leaked. */
export function toActionError(e: unknown): { ok: false; error: string; fieldErrors?: Record<string, string> } {
  if (e instanceof ZodError) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of e.issues) fieldErrors[issue.path.join(".")] ??= issue.message;
    return { ok: false, error: "Please check the highlighted fields.", fieldErrors };
  }
  if (e instanceof Error && KNOWN.has(e.name)) {
    const fieldErrors = (e as { fieldErrors?: Record<string, string> }).fieldErrors;
    return fieldErrors ? { ok: false, error: e.message, fieldErrors } : { ok: false, error: e.message };
  }
  // Postgres exclusion constraint violation = overlapping committed booking.
  const code = typeof e === "object" && e && "code" in e ? String((e as { code: unknown }).code) : null;
  if (code === "23P01") {
    return { ok: false, error: "Those dates were just booked by someone else. Please choose different dates." };
  }
  if (code === "23514") return { ok: false, error: "That action is no longer possible for this booking. Refresh and try again." };
  if (code === "42501") return { ok: false, error: "You are not allowed to do that." };
  if (code === "23505") return { ok: false, error: "This has already been submitted." };
  // Re-throw Next.js control flow (redirect / notFound).
  if (e instanceof Error && "digest" in e && typeof (e as { digest?: unknown }).digest === "string" && String((e as { digest: string }).digest).startsWith("NEXT_")) {
    throw e;
  }
  console.error("[action] unexpected error", e);
  return { ok: false, error: "Something went wrong. Please try again." };
}

export async function runAction<T>(fn: () => Promise<T>): Promise<ActionResult<T>> {
  try {
    const data = await fn();
    return { ok: true, data };
  } catch (e) {
    return toActionError(e);
  }
}
