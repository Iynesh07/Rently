import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export function EmptyState({ icon: Icon, title, body, action, className }: { icon: LucideIcon; title: string; body: string; action?: React.ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-col items-start gap-4 rounded-[2rem] border border-dashed border-border bg-card/60 p-8 md:p-10", className)}>
      <span className="flex size-12 items-center justify-center rounded-2xl bg-brand-soft text-brand">
        <Icon className="size-5" strokeWidth={1.75} />
      </span>
      <div>
        <h3 className="text-lg font-semibold">{title}</h3>
        <p className="mt-1 max-w-[52ch] text-sm leading-relaxed text-muted-foreground">{body}</p>
      </div>
      {action}
    </div>
  );
}

export function PageHeader({ eyebrow, title, description, actions }: { eyebrow?: string; title: string; description?: string; actions?: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
      <div>
        {eyebrow ? <p className="text-xs font-semibold tracking-[0.18em] text-brand uppercase">{eyebrow}</p> : null}
        <h1 className="mt-2 text-3xl font-semibold md:text-4xl">{title}</h1>
        {description ? <p className="mt-2 max-w-[65ch] text-muted-foreground">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
    </div>
  );
}

export function Container({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("mx-auto w-full max-w-[1400px] px-4 md:px-8", className)}>{children}</div>;
}

export function Panel({ children, className }: { children: React.ReactNode; className?: string }) {
  return <section className={cn("rounded-[1.75rem] border border-border bg-card p-5 shadow-soft md:p-7", className)}>{children}</section>;
}

export function Notice({ tone = "info", children, className }: { tone?: "info" | "warn" | "success" | "danger"; children: React.ReactNode; className?: string }) {
  const styles = {
    info: "bg-muted text-foreground",
    warn: "bg-warn-soft text-warn",
    success: "bg-brand-soft text-brand",
    danger: "bg-destructive/10 text-destructive",
  }[tone];
  return <div className={cn("rounded-2xl px-4 py-3 text-sm leading-relaxed", styles, className)}>{children}</div>;
}
