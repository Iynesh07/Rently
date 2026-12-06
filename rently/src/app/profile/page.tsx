import Link from "next/link";
import { Container, PageHeader, Panel } from "@/components/ui-kit";
import { ProfileForms } from "@/components/profile-forms";
import { requireViewer } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { getLocalities } from "@/lib/location";

export const metadata = { title: "Profile and verification" };

export default async function ProfilePage() {
  const viewer = await requireViewer("/profile");
  const admin = createAdminClient();
  const [localities, { data: profile }, { data: business }] = await Promise.all([
    getLocalities(),
    admin.from("profiles").select("bio, deletion_requested_at").eq("id", viewer.id).single(),
    admin.from("businesses").select("business_name, description, verification_status").eq("owner_id", viewer.id).maybeSingle(),
  ]);
  return (
    <Container className="max-w-4xl py-10">
      <PageHeader
        eyebrow="Account"
        title="Profile and verification"
        description="Verification raises your rental limits and helps owners and renters trust you. Rently stores only what it needs."
        actions={
          <Link href={`/users/${viewer.id}`} className="text-sm underline-offset-4 hover:underline">
            View public profile
          </Link>
        }
      />
      <ProfileForms
        viewer={{
          fullName: viewer.fullName,
          email: viewer.email,
          emailVerified: viewer.emailVerified,
          phone: viewer.phone,
          phoneVerified: viewer.phoneVerified,
          identityStatus: viewer.identityStatus,
          homeLocalityId: viewer.homeLocalityId,
          avatarUrl: viewer.avatarUrl,
          bio: profile?.bio ?? "",
          deletionRequested: Boolean(profile?.deletion_requested_at),
        }}
        localities={localities.map((l) => ({ id: l.id, name: l.name }))}
        business={business ? { name: business.business_name, description: business.description ?? "", status: business.verification_status } : null}
      />
      <Panel className="mt-8">
        <h2 className="font-sans text-lg font-semibold tracking-normal">What others can see</h2>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          Your first name and last initial, avatar, bio, neighbourhood, member-since month, verification badges and your separate owner and renter ratings. Your email, phone and addresses are never public; pickup addresses are shared only with a renter after a confirmed booking.
        </p>
      </Panel>
    </Container>
  );
}
