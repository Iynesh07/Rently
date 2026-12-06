import { ConditionCapturePage } from "@/components/booking/condition-capture-page";

export const metadata = { title: "Return" };

export default async function ReturnPage({ params }: PageProps<"/bookings/[id]/return">) {
  const { id } = await params;
  return <ConditionCapturePage id={id} stage="return" />;
}
