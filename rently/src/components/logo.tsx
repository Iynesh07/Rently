import Link from "next/link";
import { cn } from "@/lib/utils";

export function Logo({ className, light }: { className?: string; light?: boolean }) {
  return (
    <Link href="/" className={cn("font-display text-[22px] font-bold tracking-tight", light ? "text-paper" : "text-foreground", className)} aria-label="Rently home">
      rently<span className="text-brand">.</span>
    </Link>
  );
}
