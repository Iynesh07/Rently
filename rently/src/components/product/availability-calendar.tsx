import { cn } from "@/lib/utils";

/** 8-week availability strip. Busy ranges carry no renter information. */
export function AvailabilityCalendar({ busy, weeks = 8 }: { busy: { start_at: string; end_at: string; kind: string }[]; weeks?: number }) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const startOffset = (today.getDay() + 6) % 7;
  const first = new Date(today.getTime() - startOffset * 86400_000);
  const days = Array.from({ length: weeks * 7 }, (_, i) => new Date(first.getTime() + i * 86400_000));
  const isBusy = (d: Date) => {
    const s = d.getTime();
    const e = s + 86400_000;
    return busy.some((b) => new Date(b.start_at).getTime() < e && new Date(b.end_at).getTime() > s);
  };
  return (
    <div>
      <div className="grid grid-cols-7 gap-1.5 text-center text-[11px] text-muted-foreground">
        {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
          <span key={d}>{d}</span>
        ))}
      </div>
      <div className="mt-2 grid grid-cols-7 gap-1.5">
        {days.map((d) => {
          const past = d < today;
          const b = !past && isBusy(d);
          return (
            <div
              key={d.toISOString()}
              title={b ? "Unavailable" : past ? "" : "Available"}
              className={cn(
                "flex aspect-square items-center justify-center rounded-xl text-xs tabular",
                past && "text-muted-foreground/40",
                !past && !b && "bg-brand-soft/60 text-foreground",
                b && "bg-muted text-muted-foreground line-through",
                d.getTime() === today.getTime() && "ring-2 ring-foreground",
              )}
            >
              {d.getDate()}
            </div>
          );
        })}
      </div>
      <div className="mt-3 flex gap-4 text-xs text-muted-foreground">
        <span className="flex items-center gap-1.5">
          <span className="size-3 rounded bg-brand-soft" /> Available
        </span>
        <span className="flex items-center gap-1.5">
          <span className="size-3 rounded bg-muted" /> Booked or blocked
        </span>
      </div>
    </div>
  );
}
