import { BadgeCheck, ClipboardCheck, MapPin } from "lucide-react";
import { Container } from "@/components/ui-kit";

export function AuthShell({ title, subtitle, children, error }: { title: string; subtitle: string; children: React.ReactNode; error?: string }) {
  return (
    <Container className="grid min-h-[calc(100dvh-4rem)] items-center gap-12 py-12 md:grid-cols-[1fr_1fr]">
      <div className="mx-auto w-full max-w-md md:order-2">
        <h1 className="text-3xl font-semibold">{title}</h1>
        <p className="mt-2 text-muted-foreground">{subtitle}</p>
        {error ? <p className="mt-4 rounded-xl bg-warn-soft px-3.5 py-2.5 text-sm text-warn">{error}</p> : null}
        <div className="mt-8">{children}</div>
      </div>
      <div className="hidden rounded-[2.5rem] bg-foreground p-10 text-background md:order-1 md:block">
        <p className="font-display text-4xl leading-tight font-semibold">Own less.<br />Experience more.</p>
        <ul className="mt-10 space-y-6 text-background/80">
          <li className="flex gap-3">
            <BadgeCheck className="size-5 shrink-0 text-brand-soft" strokeWidth={1.75} /> Verified email and mobile for every member.
          </li>
          <li className="flex gap-3">
            <ClipboardCheck className="size-5 shrink-0 text-brand-soft" strokeWidth={1.75} /> Photo-documented handover and return on every rental.
          </li>
          <li className="flex gap-3">
            <MapPin className="size-5 shrink-0 text-brand-soft" strokeWidth={1.75} /> Your exact address is never shown publicly.
          </li>
        </ul>
      </div>
    </Container>
  );
}
