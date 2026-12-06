import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { Container } from "@/components/ui-kit";

const NAV = [
  ["/admin", "Overview"],
  ["/admin/listings", "Listings"],
  ["/admin/users", "Users"],
  ["/admin/bookings", "Bookings"],
  ["/admin/disputes", "Disputes"],
  ["/admin/reports", "Reports"],
  ["/admin/localities", "Localities"],
  ["/admin/categories", "Categories"],
  ["/admin/settings", "Settings"],
  ["/admin/audit", "Audit log"],
] as const;

export default async function AdminLayout({ children }: LayoutProps<"/admin">) {
  await requireAdmin();
  return (
    <Container className="py-8">
      <div className="grid gap-8 lg:grid-cols-[200px_1fr]">
        <nav className="scrollbar-none -mx-4 flex gap-1 overflow-x-auto px-4 lg:mx-0 lg:flex-col lg:px-0" aria-label="Admin">
          <p className="mb-2 hidden text-xs font-semibold tracking-[0.18em] text-brand uppercase lg:block">Admin</p>
          {NAV.map(([href, label]) => (
            <Link key={href} href={href} className="shrink-0 rounded-xl px-3 py-2 text-sm transition hover:bg-accent">
              {label}
            </Link>
          ))}
        </nav>
        <div className="min-w-0">{children}</div>
      </div>
    </Container>
  );
}
