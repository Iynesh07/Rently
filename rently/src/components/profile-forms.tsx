"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { BadgeCheck, Building2, Mail, Phone, ShieldQuestion } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Notice, Panel } from "@/components/ui-kit";
import { Pill } from "@/components/status-badge";
import { uploadFile } from "@/components/uploads";
import { requestDeletionAction, requestIdentityAction, saveBusinessAction, sendPhoneOtpAction, updateProfileAction, verifyPhoneOtpAction } from "@/app/actions/profile";
import { initials } from "@/lib/format";

interface Props {
  viewer: {
    fullName: string;
    email: string | null;
    emailVerified: boolean;
    phone: string | null;
    phoneVerified: boolean;
    identityStatus: string;
    homeLocalityId: string | null;
    avatarUrl: string | null;
    bio: string;
    deletionRequested: boolean;
  };
  localities: { id: string; name: string }[];
  business: { name: string; description: string; status: string } | null;
}

export function ProfileForms({ viewer, localities, business }: Props) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [name, setName] = useState(viewer.fullName);
  const [bio, setBio] = useState(viewer.bio);
  const [home, setHome] = useState(viewer.homeLocalityId ?? "");
  const [phone, setPhone] = useState(viewer.phone ?? "");
  const [otpSent, setOtpSent] = useState(false);
  const [sandboxCode, setSandboxCode] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [bizName, setBizName] = useState(business?.name ?? "");
  const [bizDesc, setBizDesc] = useState(business?.description ?? "");
  const avatarInput = useRef<HTMLInputElement>(null);

  const run = (fn: () => Promise<{ ok: boolean; error?: string }>, msg: string) =>
    start(async () => {
      const res = await fn();
      if (!res.ok) return void toast.error(res.error);
      toast.success(msg);
      router.refresh();
    });

  return (
    <div className="mt-8 grid gap-6">
      <Panel>
        <h2 className="font-sans text-lg font-semibold tracking-normal">Verification</h2>
        <ul className="mt-4 divide-y divide-border">
          <li className="flex flex-wrap items-center justify-between gap-3 py-4">
            <span className="flex items-center gap-3">
              <Mail className="size-5 text-muted-foreground" strokeWidth={1.75} />
              <span>
                <span className="block font-medium">Email</span>
                <span className="text-sm text-muted-foreground">{viewer.email}</span>
              </span>
            </span>
            <Pill tone={viewer.emailVerified ? "success" : "warning"}>{viewer.emailVerified ? "Verified" : "Check your inbox"}</Pill>
          </li>
          <li className="py-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="flex items-center gap-3">
                <Phone className="size-5 text-muted-foreground" strokeWidth={1.75} />
                <span>
                  <span className="block font-medium">Mobile number</span>
                  <span className="text-sm text-muted-foreground">Never shown publicly. Shared with the other party only after a confirmed booking, if you choose to share it in chat.</span>
                </span>
              </span>
              <Pill tone={viewer.phoneVerified ? "success" : "warning"}>{viewer.phoneVerified ? "Verified" : "Not verified"}</Pill>
            </div>
            {!viewer.phoneVerified ? (
              <div className="mt-4 grid max-w-md gap-3">
                <div className="flex gap-2">
                  <Input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="98401 23456" inputMode="tel" aria-label="Mobile number" />
                  <Button
                    variant="outline"
                    disabled={pending || phone.length < 10}
                    onClick={() =>
                      start(async () => {
                        const res = await sendPhoneOtpAction(phone);
                        if (!res.ok) return void toast.error(res.error);
                        setOtpSent(true);
                        setSandboxCode(res.data?.sandboxCode ?? null);
                      })
                    }
                  >
                    Send code
                  </Button>
                </div>
                {sandboxCode ? <Notice tone="warn">Sandbox SMS (no SMS provider configured): your code is <strong className="tabular">{sandboxCode}</strong></Notice> : null}
                {otpSent ? (
                  <div className="flex gap-2">
                    <Input value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))} placeholder="6-digit code" inputMode="numeric" aria-label="Verification code" />
                    <Button disabled={pending || code.length !== 6} onClick={() => run(() => verifyPhoneOtpAction(phone, code), "Mobile number verified")}>
                      Verify
                    </Button>
                  </div>
                ) : null}
              </div>
            ) : null}
          </li>
          <li className="flex flex-wrap items-center justify-between gap-3 py-4">
            <span className="flex items-center gap-3">
              <ShieldQuestion className="size-5 text-muted-foreground" strokeWidth={1.75} />
              <span>
                <span className="block font-medium">Identity check</span>
                <span className="text-sm text-muted-foreground">Needed for high-value rentals. Rently does not store copies of your ID documents.</span>
              </span>
            </span>
            {viewer.identityStatus === "verified" ? (
              <Pill tone="success">
                <BadgeCheck className="size-3" /> Verified
              </Pill>
            ) : viewer.identityStatus === "pending" ? (
              <Pill tone="warning">Pending review</Pill>
            ) : (
              <Button size="sm" variant="outline" disabled={pending} onClick={() => run(requestIdentityAction, "Identity check requested")}>
                Request check
              </Button>
            )}
          </li>
        </ul>
      </Panel>

      <Panel>
        <h2 className="font-sans text-lg font-semibold tracking-normal">Public profile</h2>
        <div className="mt-5 flex items-center gap-4">
          <span className="flex size-16 items-center justify-center overflow-hidden rounded-2xl bg-brand-soft font-display text-xl font-semibold text-brand">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {viewer.avatarUrl ? <img src={viewer.avatarUrl} alt="" className="size-full object-cover" /> : initials(viewer.fullName)}
          </span>
          <Button variant="outline" size="sm" onClick={() => avatarInput.current?.click()}>
            Change photo
          </Button>
          <input
            ref={avatarInput}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            hidden
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              const res = await uploadFile({ kind: "avatar" }, f);
              if (!res.ok) return void toast.error(res.error);
              router.refresh();
            }}
          />
        </div>
        <div className="mt-6 grid gap-5 md:grid-cols-2">
          <div className="grid gap-2">
            <Label htmlFor="fn">Full name</Label>
            <Input id="fn" value={name} onChange={(e) => setName(e.target.value)} />
            <p className="text-xs text-muted-foreground">Shown as first name and last initial.</p>
          </div>
          <div className="grid gap-2">
            <Label htmlFor="hl">Home neighbourhood</Label>
            <select id="hl" value={home} onChange={(e) => setHome(e.target.value)} className="h-11 rounded-xl border border-input bg-card px-3 text-sm">
              <option value="">Prefer not to say</option>
              {localities.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </select>
          </div>
          <div className="grid gap-2 md:col-span-2">
            <Label htmlFor="bio">About you</Label>
            <Textarea id="bio" value={bio} onChange={(e) => setBio(e.target.value)} maxLength={600} placeholder="A line about you and how you look after things." />
          </div>
        </div>
        <Button className="mt-5" disabled={pending} onClick={() => run(() => updateProfileAction({ fullName: name, bio, homeLocalityId: home || null }), "Profile saved")}>
          Save profile
        </Button>
      </Panel>

      <Panel>
        <h2 className="flex items-center gap-2 font-sans text-lg font-semibold tracking-normal">
          <Building2 className="size-5" strokeWidth={1.75} /> Business account
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">Rent out inventory as a business. Business verification is reviewed by Rently. Staff accounts and bulk upload are coming later.</p>
        <div className="mt-5 grid gap-5 md:grid-cols-2">
          <div className="grid gap-2">
            <Label htmlFor="bn">Business name</Label>
            <Input id="bn" value={bizName} onChange={(e) => setBizName(e.target.value)} />
          </div>
          <div className="grid gap-2 md:col-span-2">
            <Label htmlFor="bd">Description</Label>
            <Textarea id="bd" value={bizDesc} onChange={(e) => setBizDesc(e.target.value)} />
          </div>
        </div>
        <div className="mt-5 flex items-center gap-3">
          <Button variant="outline" disabled={pending || bizName.trim().length < 2} onClick={() => run(() => saveBusinessAction({ name: bizName, description: bizDesc }), "Business profile saved")}>
            {business ? "Update business" : "Create business profile"}
          </Button>
          {business ? <Pill tone={business.status === "verified" ? "success" : "neutral"}>{business.status}</Pill> : null}
        </div>
      </Panel>

      <Panel>
        <h2 className="font-sans text-lg font-semibold tracking-normal">Your data</h2>
        {viewer.deletionRequested ? (
          <p className="mt-2 text-sm text-muted-foreground">Deletion requested. Your listings are archived; records needed for completed transactions and disputes are kept for the legally required period, then removed.</p>
        ) : (
          <>
            <p className="mt-2 text-sm text-muted-foreground">Request account deletion. Listings are archived immediately; transaction records are retained only as long as required.</p>
            <Button
              variant="ghost"
              className="mt-3 text-destructive"
              disabled={pending}
              onClick={() => {
                if (confirm("Request deletion of your account?")) run(requestDeletionAction, "Deletion requested");
              }}
            >
              Request account deletion
            </Button>
          </>
        )}
      </Panel>
    </div>
  );
}
