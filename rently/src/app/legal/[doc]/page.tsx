import { notFound } from "next/navigation";
import { Container, Notice } from "@/components/ui-kit";

const DOCS: Record<string, { title: string; body: string[] }> = {
  privacy: {
    title: "Privacy notice (draft)",
    body: [
      "Rently collects your name, email, mobile number, addresses you add for pickup, photos you upload, messages, booking and payment records.",
      "We use this to run rentals, verify accounts, prevent fraud, resolve disputes and meet legal obligations. We do not sell personal data.",
      "Public profiles show first name and last initial, neighbourhood, verification badges and ratings. Contact details and exact addresses are never public.",
      "Handover and dispute evidence is visible only to the two booking parties and authorised Rently reviewers.",
      "You can request account deletion from your profile. Records needed for completed transactions and disputes are retained only for the legally required period.",
      "This draft is intended to be aligned with the Digital Personal Data Protection Act, 2023 and reviewed by counsel before launch.",
    ],
  },
  terms: {
    title: "Terms of use (draft)",
    body: [
      "Owners must own or be authorised to rent the items they list, describe them honestly, and disclose existing damage.",
      "Renters must use items with reasonable care, return them on time, and record the item's condition at handover and return.",
      "Payments, refundable deposits and refunds are processed by our payment partner. Rently does not hold customer funds outside regulated payment flows.",
      "Deposit deductions require the renter's agreement or a Rently decision made on the evidence. Normal wear and tear and pre-existing damage are not chargeable.",
      "Some categories (for example motorcycles) are not available until regulatory, licensing, insurance and safety requirements are in place.",
      "These terms are a draft for the MVP and will be reviewed by qualified professionals before a production launch.",
    ],
  },
};

export async function generateMetadata({ params }: PageProps<"/legal/[doc]">) {
  const { doc } = await params;
  return { title: DOCS[doc]?.title ?? "Legal" };
}

export default async function LegalPage({ params }: PageProps<"/legal/[doc]">) {
  const { doc } = await params;
  const d = DOCS[doc];
  if (!d) notFound();
  return (
    <Container className="max-w-3xl py-14">
      <h1 className="text-4xl font-semibold">{d.title}</h1>
      <ul className="mt-8 list-disc space-y-3 pl-5 leading-relaxed text-muted-foreground">
        {d.body.map((b) => (
          <li key={b}>{b}</li>
        ))}
      </ul>
      <Notice tone="warn" className="mt-10">
        Draft for development. Not legal advice. Obtain professional review before production use.
      </Notice>
    </Container>
  );
}
