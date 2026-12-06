import Link from "next/link";
import { Logo } from "@/components/logo";

export function SiteFooter() {
  return (
    <footer className="mt-24 border-t border-border bg-paper">
      <div className="mx-auto grid max-w-[1400px] gap-10 px-4 py-14 md:grid-cols-[2fr_1fr_1fr_1fr] md:px-8">
        <div className="max-w-sm">
          <Logo />
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
            Own less. Experience more. A neighbourhood rental marketplace built around verified people, documented handovers and honest listings.
          </p>
          <p className="mt-4 text-xs text-muted-foreground">Currently live in selected Chennai neighbourhoods.</p>
        </div>
        <FooterCol title="Rent" links={[["Explore rentals", "/explore"], ["How renting works", "/#how-renting-works"], ["Trust and safety", "/trust"]]} />
        <FooterCol title="Earn" links={[["List an item", "/listings/new"], ["How listing works", "/#how-listing-works"], ["Owner dashboard", "/dashboard/listings"]]} />
        <FooterCol title="Rently" links={[["FAQ", "/#faq"], ["Privacy", "/legal/privacy"], ["Terms", "/legal/terms"]]} />
      </div>
      <div className="border-t border-border">
        <div className="mx-auto flex max-w-[1400px] flex-col gap-2 px-4 py-5 text-xs text-muted-foreground md:flex-row md:justify-between md:px-8">
          <span>Rently MVP. Policies are drafts pending professional legal review.</span>
          <span>Made in Chennai</span>
        </div>
      </div>
    </footer>
  );
}

function FooterCol({ title, links }: { title: string; links: [string, string][] }) {
  return (
    <div>
      <h3 className="text-sm font-semibold">{title}</h3>
      <ul className="mt-3 space-y-2 text-sm text-muted-foreground">
        {links.map(([label, href]) => (
          <li key={href}>
            <Link href={href} className="transition hover:text-foreground">
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
