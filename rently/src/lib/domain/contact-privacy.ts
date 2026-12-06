const PHONE = /(?:\+?91[\s-]?)?\b[6-9](?:[\s-]?\d){9}\b/g;
const EMAIL = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const UPI = /\b[\w.-]{2,}@(?:ok\w+|upi|ybl|paytm|ibl|axl|apl)\b/gi;

/**
 * Before a booking is confirmed, contact details are masked in chat so that deals and payments
 * stay on-platform (protecting both sides). After confirmation, messages are shown as written.
 */
export function maskContactDetails(text: string): { text: string; masked: boolean } {
  let masked = false;
  const out = text
    .replace(UPI, () => {
      masked = true;
      return "[payment ID hidden]";
    })
    .replace(EMAIL, () => {
      masked = true;
      return "[email hidden]";
    })
    .replace(PHONE, () => {
      masked = true;
      return "[phone hidden]";
    });
  return { text: out, masked };
}

export const CONTACT_SHARING_STATUSES = new Set([
  "CONFIRMED",
  "HANDOVER_PENDING",
  "ACTIVE",
  "RETURN_REQUESTED",
  "RETURN_INSPECTION",
  "DISPUTE_OPEN",
  "COMPLETED",
]);
