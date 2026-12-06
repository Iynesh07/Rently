import { ConditionCapturePage } from "@/components/booking/condition-capture-page";

export const metadata = { title: "Handover" };

export default async function HandoverPage({ params }: PageProps<"/bookings/[id]/handover">) {
  const { id } = await params;
  return <ConditionCapturePage id={id} stage="handover" />;
}
