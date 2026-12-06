/**
 * Rently render worker: polls render_jobs, renders Remotion templates to MP4, uploads them to the
 * `renders` bucket and attaches the video to the listing as a template_video (never replacing photos).
 *
 * Run separately from the web app:  npm run worker:render
 */
import { config } from "dotenv";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createClient } from "@supabase/supabase-js";
import { bundle } from "@remotion/bundler";
import { renderMedia, selectComposition } from "@remotion/renderer";
import { COMPOSITION_ID } from "../src/remotion/registry";
import { ShowcasePropsSchema, TEMPLATE_META, type TemplateId } from "../src/remotion/schema";

config({ path: ".env.local" });
config();

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) throw new Error("NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required.");
const db = createClient(url, key, { auth: { persistSession: false } });

const POLL_MS = Number(process.env.RENDER_POLL_MS ?? 5000);
// Remotion serves the bundle on its own port; keep it away from the Next.js dev server (3000).
const RENDER_PORT = Number(process.env.RENDER_PORT ?? 3910);
const MAX_ATTEMPTS = 3;
const once = process.argv.includes("--once");

let serveUrl: string | null = null;
async function getBundle() {
  if (!serveUrl) {
    console.log("[render] bundling Remotion project...");
    serveUrl = await bundle({ entryPoint: join(process.cwd(), "src/remotion/index.ts"), webpackOverride: (c) => c });
  }
  return serveUrl;
}

interface Job {
  id: string;
  product_id: string;
  template_id: TemplateId;
  input_props: unknown;
  attempts: number;
}

async function claimJob(): Promise<Job | null> {
  const { data } = await db.from("render_jobs").select("*").eq("status", "queued").order("created_at").limit(1);
  const job = data?.[0] as Job | undefined;
  if (!job) return null;
  // Compare-and-set claim so two workers never render the same job.
  const { data: claimed } = await db
    .from("render_jobs")
    .update({ status: "rendering", locked_at: new Date().toISOString(), attempts: job.attempts + 1, progress: 0 })
    .eq("id", job.id)
    .eq("status", "queued")
    .select("*")
    .maybeSingle();
  return (claimed as Job) ?? null;
}

async function processJob(job: Job) {
  const props = ShowcasePropsSchema.parse(job.input_props);
  const id = COMPOSITION_ID[job.template_id];
  const work = mkdtempSync(join(tmpdir(), "rently-render-"));
  const out = join(work, `${job.id}.mp4`);
  try {
    const serve = await getBundle();
    const composition = await selectComposition({ serveUrl: serve, id, inputProps: props, port: RENDER_PORT });
    let last = 0;
    await renderMedia({
      composition,
      serveUrl: serve,
      codec: "h264",
      outputLocation: out,
      inputProps: props,
      port: RENDER_PORT,
      onProgress: ({ progress }) => {
        if (progress - last >= 0.1) {
          last = progress;
          void db.from("render_jobs").update({ progress: Math.min(0.99, Number(progress.toFixed(3))) }).eq("id", job.id);
        }
      },
    });

    const path = `${job.product_id}/${job.id}.mp4`;
    const up = await db.storage.from("renders").upload(path, readFileSync(out), { contentType: "video/mp4", upsert: true });
    if (up.error) throw new Error(`upload failed: ${up.error.message}`);
    const publicUrl = db.storage.from("renders").getPublicUrl(path).data.publicUrl;

    // Replace an earlier video made from the same template (regeneration), keep everything else.
    await db.from("product_media").delete().eq("product_id", job.product_id).eq("source_type", "template_video").eq("caption", TEMPLATE_META[job.template_id].label);
    const { data: media, error } = await db
      .from("product_media")
      .insert({
        product_id: job.product_id,
        media_type: "video",
        source_type: "template_video",
        storage_bucket: "renders",
        storage_path: path,
        media_url: publicUrl,
        thumbnail_url: props.images[0] ?? null,
        caption: TEMPLATE_META[job.template_id].label,
        display_order: 100,
      })
      .select("id")
      .single();
    if (error) throw new Error(error.message);
    await db.from("render_jobs").update({ status: "succeeded", progress: 1, output_path: path, media_id: media.id, finished_at: new Date().toISOString(), error: null }).eq("id", job.id);
    console.log(`[render] ${job.id} done -> ${path}`);
  } catch (e) {
    const message = (e as Error).message.slice(0, 500);
    const failed = job.attempts >= MAX_ATTEMPTS;
    await db.from("render_jobs").update({ status: failed ? "failed" : "queued", error: message, locked_at: null }).eq("id", job.id);
    console.error(`[render] ${job.id} ${failed ? "failed" : "will retry"}: ${message}`);
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

async function recoverStale() {
  // Jobs locked for >15 min (crashed worker) go back to the queue.
  const cutoff = new Date(Date.now() - 15 * 60_000).toISOString();
  await db.from("render_jobs").update({ status: "queued", locked_at: null }).eq("status", "rendering").lt("locked_at", cutoff);
}

async function main() {
  console.log("[render] worker started");
  for (;;) {
    await recoverStale();
    const job = await claimJob();
    if (job) await processJob(job);
    else if (once) break;
    else await new Promise((r) => setTimeout(r, POLL_MS));
    if (once && !job) break;
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
