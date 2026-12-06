# Remotion: product videos and in-app visuals

## What uses Remotion

| Where | How |
| --- | --- |
| Landing hero | `RentalLoop` composition played live with `@remotion/player` (no video file): an animated walk-through of one rental's trust loop. |
| Listing wizard, step 5 | `TemplatePreview` plays the selected template live with the listing's real, owner-confirmed data and photos, before rendering. |
| Product page | Rendered MP4s (from the worker) appear in the gallery labelled "Template video - presentation only". |

## Templates (`src/remotion/templates.tsx`)

All 1280x720, 30 fps, props validated by `ShowcasePropsSchema` (`src/remotion/schema.ts`). Every frame carries the badge "Presentation video - see original photos for actual condition".

| Id | Composition | Sequence |
| --- | --- | --- |
| `product_showcase` | `ProductShowcase` (13 s) | Intro + name/brand/model, real photos, condition, key specs, price + CTA |
| `condition_showcase` | `ConditionShowcase` (14 s) | Front, back, side, disclosed defects, included accessories |
| `clothing_showcase` | `ClothingShowcase` (14 s) | Front, back, fabric close-up, labelled size + measurements, fit + price |
| `electronics_showcase` | `ElectronicsShowcase` (13 s) | Overview, technical specs, ports/accessories, working condition, price |

Animations use `useCurrentFrame()` + `interpolate()`/`spring()` only (no CSS transitions), so Player and renderer output match. Props are built server-side by `buildShowcaseProps()` from confirmed, non-private attributes and original photos only.

## Rendering pipeline

```
Owner picks template (wizard step 5) -> requestRenderAction -> render_jobs row (queued, input_props snapshot)
worker/render-worker.ts polls -> claims job (compare-and-set) -> bundle() once -> selectComposition() -> renderMedia() h264
  -> progress written to render_jobs.progress -> upload to `renders` bucket -> product_media (template_video) -> status succeeded
Failures: retried up to 3 attempts, then `failed` with error; owner can Retry. Stale locks (>15 min) are re-queued.
Regeneration: re-rendering a template replaces the previous video of that template. Submitting a listing re-queues its templates so videos reflect final pricing.
```

Rendering never runs inside a web request.

```bash
npm run worker:render        # long-running worker
npm run worker:render:once   # drain the queue and exit (CI/cron)
npm run remotion:studio      # edit templates in Remotion Studio
```

First run downloads Chrome Headless Shell (~130 MB). The worker serves the bundle on `RENDER_PORT` (default 3910) so it never collides with the Next.js dev server. Env: `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `RENDER_POLL_MS`, `RENDER_PORT`.

## Production options

- Run the worker as its own container/VM (needs Chrome dependencies), scale horizontally (claims are atomic).
- Or replace `processJob` with Remotion Lambda / Vercel Sandbox rendering; keep `render_jobs` as the queue/status table.
- Remotion requires a company license for commercial use by organisations above the free tier threshold; review https://www.remotion.dev/license before launch.

## Future-ready

`product_media.media_type` already supports `spin360_frame` (viewer implemented) and `model3d`; `source_type` supports `ai_enhanced` for background removal/enhancement. Hotspots, AR and 3D viewers can be added as new gallery item kinds without schema changes.
