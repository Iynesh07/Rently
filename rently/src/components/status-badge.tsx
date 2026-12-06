import { STATUS_LABEL, STATUS_TONE, type BookingStatus } from "@/lib/domain/booking-machine";
import { cn } from "@/lib/utils";

const TONE: Record<string, string> = {
  neutral: "bg-muted text-muted-foreground",
  progress: "bg-secondary text-foreground",
  success: "bg-brand-soft text-brand",
  warning: "bg-warn-soft text-warn",
  danger: "bg-destructive/10 text-destructive",
};

export function BookingStatusBadge({ status, className }: { status: BookingStatus; className?: string }) {
  const tone = STATUS_TONE[status];
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium", TONE[tone], className)}>
      <span className={cn("size-1.5 rounded-full bg-current", (tone === "progress" || tone === "warning") && "animate-pulse")} />
      {STATUS_LABEL[status]}
    </span>
  );
}

export function Pill({ children, tone = "neutral", className }: { children: React.ReactNode; tone?: keyof typeof TONE; className?: string }) {
  return <span className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium", TONE[tone], className)}>{children}</span>;
}
