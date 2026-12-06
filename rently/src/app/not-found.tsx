import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Container } from "@/components/ui-kit";

export default function NotFound() {
  return (
    <Container className="flex min-h-[60dvh] flex-col items-start justify-center gap-4 py-20">
      <p className="text-xs font-semibold tracking-[0.18em] text-brand uppercase">404</p>
      <h1 className="text-4xl font-semibold">This page isn&apos;t here</h1>
      <p className="max-w-[50ch] text-muted-foreground">The listing may have been paused or removed, or the link is incomplete.</p>
      <Button asChild>
        <Link href="/explore">Explore rentals</Link>
      </Button>
    </Container>
  );
}
