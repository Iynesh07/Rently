"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Info, MessageCircle, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { requestBookingAction } from "@/app/actions/bookings";
import { calculateQuote, formatINR, PricingError, UNIT_LABEL, type FeeSettings, type FulfilmentMethod, type PricedProduct, type RentalUnit } from "@/lib/domain/pricing";
import { fromLocalInput, toLocalInput } from "@/lib/format";

/** Tomorrow at the top of the hour, for the minimum duration (at least a day). */
function defaultRange(minHours: number) {
  const s = new Date();
  s.setTime(s.getTime() + 24 * 3600_000);
  s.setMinutes(0, 0, 0);
  const hours = Math.max(minHours, 24);
  return { start: toLocalInput(s), end: toLocalInput(new Date(s.getTime() + hours * 3600_000)) };
}

const FULFILMENT_LABEL: Record<FulfilmentMethod, string> = {
  renter_pickup: "I'll pick it up",
  owner_delivery: "Owner delivers",
  platform_delivery: "Rently delivery",
  partner_delivery: "Delivery partner",
};

interface Props {
  productId: string;
  product: PricedProduct;
  displayPrice: { paise: number; unit: RentalUnit };
  fees: FeeSettings;
  signedIn: boolean;
  isOwner: boolean;
  bookable: boolean;
  cancellationCopy: string;
}

export function BookingPanel({ productId, product, displayPrice, fees, signedIn, isOwner, bookable, cancellationCopy }: Props) {
  const router = useRouter();
  const [start, setStart] = useState(() => defaultRange(product.min_duration_hours).start);
  const [end, setEnd] = useState(() => defaultRange(product.min_duration_hours).end);
  const [fulfilment, setFulfilment] = useState<FulfilmentMethod>((product.fulfilment_options[0] as FulfilmentMethod) ?? "renter_pickup");
  const [note, setNote] = useState("");
  const [pending, startTransition] = useTransition();

  const quote = useMemo(() => {
    try {
      return { ok: true as const, q: calculateQuote(product, fromLocalInput(start), fromLocalInput(end), fulfilment, fees) };
    } catch (e) {
      return { ok: false as const, error: e instanceof PricingError ? e.message : "Choose valid dates." };
    }
  }, [product, start, end, fulfilment, fees]);

  function submit() {
    startTransition(async () => {
      const res = await requestBookingAction({ productId, start, end, fulfilment, note: note || undefined });
      if (!res.ok) return void toast.error(res.error);
      toast.success(res.data?.review ? "Request sent. Rently will review it before the owner can accept." : "Request sent to the owner.");
      router.push(`/bookings/${res.data?.bookingId}`);
    });
  }

  return (
    <div className="rounded-[2rem] border border-border bg-card p-6 shadow-lift">
      <p className="tabular">
        <span className="font-display text-3xl font-semibold">{formatINR(displayPrice.paise)}</span>
        <span className="text-muted-foreground"> / {UNIT_LABEL[displayPrice.unit]}</span>
      </p>
      {product.security_deposit_paise > 0 ? (
        <p className="mt-1 text-sm text-muted-foreground">+ {formatINR(product.security_deposit_paise)} refundable deposit</p>
      ) : null}

      <div className="mt-6 grid gap-2">
        <div className="grid gap-1.5">
          <Label htmlFor="start" className="text-xs">
            Start
          </Label>
          <input id="start" type="datetime-local" value={start} onChange={(e) => setStart(e.target.value)} className="h-11 w-full min-w-0 rounded-xl border border-input bg-card px-3 text-sm" />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="end" className="text-xs">
            End
          </Label>
          <input id="end" type="datetime-local" value={end} onChange={(e) => setEnd(e.target.value)} className="h-11 w-full min-w-0 rounded-xl border border-input bg-card px-3 text-sm" />
        </div>
      </div>

      {product.fulfilment_options.length > 1 ? (
        <div className="mt-3 grid gap-1.5">
          <Label htmlFor="fulfilment" className="text-xs">
            Pickup or delivery
          </Label>
          <select id="fulfilment" value={fulfilment} onChange={(e) => setFulfilment(e.target.value as FulfilmentMethod)} className="h-11 rounded-xl border border-input bg-card px-3 text-sm">
            {product.fulfilment_options.map((f) => (
              <option key={f} value={f}>
                {FULFILMENT_LABEL[f as FulfilmentMethod] ?? f}
                {f !== "renter_pickup" && product.delivery_fee_paise ? ` (+${formatINR(product.delivery_fee_paise)})` : ""}
              </option>
            ))}
          </select>
        </div>
      ) : null}

      <div className="mt-5 border-t border-border pt-4" aria-live="polite">
        {quote.ok ? (
          <dl className="space-y-2 text-sm">
            {quote.q.lines
              .filter((l) => !l.refundable)
              .map((l) => (
                <div key={l.key} className="flex justify-between gap-4">
                  <dt className="text-muted-foreground">{l.label}</dt>
                  <dd className="tabular">{formatINR(l.amountPaise)}</dd>
                </div>
              ))}
            <div className="flex justify-between gap-4 border-t border-border pt-2 font-medium">
              <dt>Rental charges</dt>
              <dd className="tabular">{formatINR(quote.q.chargesPaise)}</dd>
            </div>
            {quote.q.depositPaise > 0 ? (
              <div className="flex justify-between gap-4 rounded-xl bg-brand-soft px-3 py-2 text-brand">
                <dt className="flex items-center gap-1.5">
                  <ShieldCheck className="size-4" strokeWidth={1.75} /> Refundable deposit
                </dt>
                <dd className="tabular">{formatINR(quote.q.depositPaise)}</dd>
              </div>
            ) : null}
            <div className="flex justify-between gap-4 pt-1 text-base font-semibold">
              <dt>Total payable</dt>
              <dd className="tabular">{formatINR(quote.q.totalPayablePaise)}</dd>
            </div>
          </dl>
        ) : (
          <p className="rounded-xl bg-warn-soft px-3 py-2 text-sm text-warn">{quote.error}</p>
        )}
      </div>

      {isOwner ? (
        <p className="mt-5 rounded-xl bg-muted px-3 py-2 text-sm">This is your listing.</p>
      ) : !bookable ? (
        <p className="mt-5 rounded-xl bg-muted px-3 py-2 text-sm">This listing is not accepting requests right now.</p>
      ) : signedIn ? (
        <>
          <div className="mt-5 grid gap-1.5">
            <Label htmlFor="note" className="flex items-center gap-1.5 text-xs">
              <MessageCircle className="size-3.5" strokeWidth={1.75} /> Message to the owner (optional)
            </Label>
            <Textarea id="note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} placeholder="What will you use it for? Any questions?" className="min-h-20" />
          </div>
          <Button className="mt-4 w-full" size="lg" disabled={!quote.ok || pending} onClick={submit}>
            {pending ? "Sending request..." : "Request booking"}
          </Button>
          <p className="mt-3 flex gap-1.5 text-xs leading-relaxed text-muted-foreground">
            <Info className="mt-0.5 size-3.5 shrink-0" strokeWidth={1.75} />
            You won&apos;t pay until the owner accepts. Chat opens with your request; phone numbers stay hidden until the booking is confirmed.
          </p>
        </>
      ) : (
        <Button asChild className="mt-5 w-full" size="lg">
          <Link href={`/login?next=/products/${productId}`}>Log in to request</Link>
        </Button>
      )}
      <p className="mt-4 text-xs text-muted-foreground">Cancellation: {cancellationCopy}</p>
    </div>
  );
}
