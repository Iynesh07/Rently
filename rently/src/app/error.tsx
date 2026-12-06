"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Container } from "@/components/ui-kit";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <Container className="flex min-h-[60dvh] flex-col items-start justify-center gap-4 py-20">
      <p className="text-xs font-semibold tracking-[0.18em] text-destructive uppercase">Something went wrong</p>
      <h1 className="text-4xl font-semibold">We couldn&apos;t load this page</h1>
      <p className="max-w-[50ch] text-muted-foreground">Please try again. If it keeps happening, the reference below helps support find the problem.</p>
      {error.digest ? <code className="rounded-lg bg-muted px-2 py-1 text-xs">{error.digest}</code> : null}
      <Button onClick={reset}>Try again</Button>
    </Container>
  );
}
