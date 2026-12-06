"use client";

import { useActionState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { magicLinkAction, signInAction, signUpAction } from "@/app/actions/auth";
import type { ActionResult } from "@/lib/action-result";

function FieldBlock({ id, label, error, helper, ...props }: React.ComponentProps<"input"> & { id: string; label: string; error?: string; helper?: string }) {
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} name={id} aria-invalid={Boolean(error)} aria-describedby={error ? `${id}-err` : undefined} {...props} />
      {helper && !error ? <p className="text-xs text-muted-foreground">{helper}</p> : null}
      {error ? (
        <p id={`${id}-err`} className="text-xs text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}

function Status({ state }: { state: ActionResult | null }) {
  if (!state) return null;
  if (state.ok) return state.message ? <p className="rounded-xl bg-brand-soft px-3.5 py-2.5 text-sm text-brand">{state.message}</p> : null;
  return <p className="rounded-xl bg-destructive/10 px-3.5 py-2.5 text-sm text-destructive">{state.error}</p>;
}

export function LoginForm({ next }: { next: string }) {
  const [state, action, pending] = useActionState(signInAction, null);
  const [magic, magicAction, magicPending] = useActionState(magicLinkAction, null);
  return (
    <div className="flex flex-col gap-6">
      <form action={action} className="flex flex-col gap-4">
        <input type="hidden" name="next" value={next} />
        <FieldBlock id="email" label="Email" type="email" autoComplete="email" required />
        <FieldBlock id="password" label="Password" type="password" autoComplete="current-password" required />
        <Status state={state} />
        <Button type="submit" size="lg" disabled={pending}>
          {pending ? "Signing in..." : "Sign in"}
        </Button>
      </form>
      <div className="flex items-center gap-3 text-xs text-muted-foreground">
        <span className="h-px flex-1 bg-border" /> or <span className="h-px flex-1 bg-border" />
      </div>
      <form action={magicAction} className="flex flex-col gap-3">
        <input type="hidden" name="next" value={next} />
        <FieldBlock id="magic-email" label="Email me a sign-in link" type="email" name="email" autoComplete="email" required />
        <Status state={magic} />
        <Button type="submit" variant="outline" disabled={magicPending}>
          {magicPending ? "Sending..." : "Send link"}
        </Button>
      </form>
      <p className="text-sm text-muted-foreground">
        New to Rently?{" "}
        <Link href="/signup" className="font-medium text-foreground underline-offset-4 hover:underline">
          Create an account
        </Link>
      </p>
    </div>
  );
}

export function SignupForm() {
  const [state, action, pending] = useActionState(signUpAction, null);
  const fe = state && !state.ok ? state.fieldErrors : undefined;
  if (state?.ok) {
    return (
      <div className="flex flex-col gap-4">
        <Status state={state} />
        <p className="text-sm leading-relaxed text-muted-foreground">
          After confirming, add and verify your mobile number from your profile. Verified accounts can rent higher-value items.
        </p>
        {process.env.NODE_ENV !== "production" ? (
          <p className="rounded-xl bg-muted px-3.5 py-2.5 text-xs">Local development: confirmation emails are captured at http://localhost:9000 (Inbucket).</p>
        ) : null}
      </div>
    );
  }
  return (
    <form action={action} className="flex flex-col gap-4">
      <FieldBlock id="fullName" label="Full name" autoComplete="name" required error={fe?.fullName} helper="Shown to others as first name and last initial." />
      <FieldBlock id="email" label="Email" type="email" autoComplete="email" required error={fe?.email} />
      <FieldBlock id="password" label="Password" type="password" autoComplete="new-password" required minLength={10} error={fe?.password} helper="At least 10 characters." />
      <label className="flex items-start gap-2.5 text-sm text-muted-foreground">
        <input type="checkbox" name="accept" className="mt-1 size-4 accent-[var(--brand)]" required />
        <span>
          I agree to the{" "}
          <Link href="/legal/terms" className="underline">
            terms
          </Link>{" "}
          and{" "}
          <Link href="/legal/privacy" className="underline">
            privacy notice
          </Link>
          .
        </span>
      </label>
      {fe?.accept ? <p className="text-xs text-destructive">{fe.accept}</p> : null}
      <Status state={state} />
      <Button type="submit" size="lg" disabled={pending}>
        {pending ? "Creating account..." : "Create account"}
      </Button>
      <p className="text-sm text-muted-foreground">
        Already have an account?{" "}
        <Link href="/login" className="font-medium text-foreground underline-offset-4 hover:underline">
          Sign in
        </Link>
      </p>
    </form>
  );
}
