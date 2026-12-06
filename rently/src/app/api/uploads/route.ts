import { NextResponse, type NextRequest } from "next/server";
import { getViewer } from "@/lib/auth";
import { handleUpload } from "@/lib/upload-handler";

export async function POST(req: NextRequest) {
  const viewer = await getViewer();
  if (!viewer) return NextResponse.json({ ok: false, error: "Sign in first." }, { status: 401 });
  const out = await handleUpload(viewer, await req.formData());
  return NextResponse.json(out.body, { status: out.status });
}
