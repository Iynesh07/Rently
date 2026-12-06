import { Container, Notice } from "@/components/ui-kit";

export const metadata = { title: "Trust and safety" };

const SECTIONS: [string, string[]][] = [
  ["Verified members", ["Every member verifies an email address. Mobile verification is needed for standard rental limits.", "High-value rentals require an identity check. Rently records the outcome, not copies of your documents."]],
  ["Honest listings", ["Listings use the owner's real photos. AI may draft details, but each one is marked until the owner confirms it.", "AI never guesses sizes, measurements, accident history or safety. Template videos are labelled as presentation, not evidence."]],
  ["Documented handovers", ["Both people photograph the item and complete the same checklist at handover and at return.", "Records are private to the two parties and Rently reviewers."]],
  ["Deposits and disputes", ["Deposits are collected and refunded through the payment provider and are never counted as anyone's income.", "Owners cannot deduct money themselves. A deduction needs the renter's agreement or a reasoned Rently decision based on evidence.", "Normal wear and tear and pre-existing damage are never chargeable.", "Every dispute action is kept in an audit trail."]],
  ["Fair eligibility rules", ["Rental limits follow published tiers (new, verified, established). Requests above a limit go to a person for review.", "Rently does not label anyone as fraudulent based on an opaque score. You can see why a request is being reviewed and appeal."]],
  ["Privacy", ["Listings show a neighbourhood and an approximate distance. Exact pickup addresses are shown only to the renter of a paid, confirmed booking.", "Phone numbers and emails typed into chat are hidden until a booking is confirmed."]],
];

export default function TrustPage() {
  return (
    <Container className="max-w-3xl py-14">
      <p className="text-xs font-semibold tracking-[0.18em] text-brand uppercase">Trust and safety</p>
      <h1 className="mt-3 text-4xl font-semibold">How Rently keeps neighbourhood rentals safe</h1>
      <div className="mt-10 grid gap-10">
        {SECTIONS.map(([title, items]) => (
          <section key={title}>
            <h2 className="text-xl font-semibold">{title}</h2>
            <ul className="mt-3 list-disc space-y-2 pl-5 leading-relaxed text-muted-foreground">
              {items.map((i) => (
                <li key={i}>{i}</li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      <Notice className="mt-12">These policies describe how the MVP works. They are not legal advice and will be reviewed by qualified professionals before a production launch.</Notice>
    </Container>
  );
}
