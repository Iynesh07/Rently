import { PageHeader, Panel } from "@/components/ui-kit";
import { SettingsForm } from "@/components/admin/controls";
import { getSettings } from "@/lib/settings";
import { getPaymentProvider } from "@/lib/payments/provider";
import { getAIProvider } from "@/lib/ai/provider";
import { getMapsProvider } from "@/lib/maps/provider";

export const metadata = { title: "Settings" };

export default async function AdminSettings() {
  const s = await getSettings();
  const payments = getPaymentProvider();
  const ai = getAIProvider();
  const maps = getMapsProvider();
  return (
    <div>
      <PageHeader eyebrow="Admin" title="Platform settings" description="Fees, moderation and rental eligibility rules. Changes are audit-logged." />
      <Panel className="mt-8">
        <SettingsForm s={s} />
      </Panel>
      <Panel className="mt-6">
        <h2 className="font-sans text-base font-semibold tracking-normal">Integrations</h2>
        <dl className="mt-3 grid gap-2 text-sm">
          <div className="flex justify-between">
            <dt className="text-muted-foreground">Payments</dt>
            <dd>{payments.name}{payments.isSandbox ? " (sandbox - no real money)" : " (live)"}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-muted-foreground">AI</dt>
            <dd>{ai.name}{ai.isMock ? " (not configured)" : ""}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-muted-foreground">Maps / geocoding</dt>
            <dd>{maps.name}{maps.isConfigured ? "" : " (locality centres used)"}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-muted-foreground">SMS / WhatsApp</dt>
            <dd>{process.env.SMS_PROVIDER ?? "not configured (sandbox OTP)"}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-muted-foreground">Email notifications</dt>
            <dd>{process.env.RESEND_API_KEY ? "Resend" : "console (development)"}</dd>
          </div>
        </dl>
      </Panel>
    </div>
  );
}
