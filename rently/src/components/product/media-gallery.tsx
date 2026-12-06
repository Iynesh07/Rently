"use client";

import { useCallback, useRef, useState } from "react";
import { Expand, Film, ImageIcon, Rotate3d, X, ZoomIn } from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

export interface GalleryItem {
  id: string;
  kind: "photo" | "owner_video" | "template_video" | "spin360";
  url: string;
  poster?: string | null;
  caption?: string | null;
  frames?: string[];
}

const KIND_LABEL: Record<GalleryItem["kind"], string> = {
  photo: "Original photo",
  owner_video: "Owner video",
  template_video: "Template video - presentation only",
  spin360: "360 view - drag to rotate",
};

export function MediaGallery({ items, name }: { items: GalleryItem[]; name: string }) {
  const [index, setIndex] = useState(0);
  const [full, setFull] = useState(false);
  const current = items[index];

  if (!current) {
    return (
      <div className="flex aspect-[4/3] items-center justify-center rounded-[2rem] bg-muted text-muted-foreground">
        <ImageIcon className="size-8" strokeWidth={1.5} />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="relative overflow-hidden rounded-[2rem] bg-muted">
        <Stage item={current} name={name} />
        <span className="absolute top-4 left-4 rounded-full bg-card/90 px-3 py-1 text-xs font-medium backdrop-blur">{KIND_LABEL[current.kind]}</span>
        {current.kind === "photo" ? (
          <button
            onClick={() => setFull(true)}
            className="absolute right-4 bottom-4 flex items-center gap-1.5 rounded-full bg-card/90 px-3 py-1.5 text-xs font-medium backdrop-blur transition active:scale-[0.98]"
          >
            <Expand className="size-3.5" strokeWidth={2} /> Full screen
          </button>
        ) : null}
      </div>
      {items.length > 1 ? (
        <div className="scrollbar-none flex gap-2 overflow-x-auto pb-1" role="tablist" aria-label="Media">
          {items.map((it, i) => (
            <button
              key={it.id}
              role="tab"
              aria-selected={i === index}
              aria-label={`${KIND_LABEL[it.kind]} ${i + 1}`}
              onClick={() => setIndex(i)}
              className={cn(
                "relative size-20 shrink-0 overflow-hidden rounded-2xl border-2 transition active:scale-[0.98]",
                i === index ? "border-foreground" : "border-transparent opacity-75 hover:opacity-100",
              )}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={it.poster ?? it.frames?.[0] ?? it.url} alt="" className="size-full object-cover" />
              {it.kind !== "photo" ? (
                <span className="absolute inset-0 flex items-center justify-center bg-foreground/35 text-background">
                  {it.kind === "spin360" ? <Rotate3d className="size-5" strokeWidth={2} /> : <Film className="size-5" strokeWidth={2} />}
                </span>
              ) : null}
            </button>
          ))}
        </div>
      ) : null}
      <Dialog open={full} onOpenChange={setFull}>
        <DialogContent showCloseButton={false} className="max-w-[min(96vw,1400px)] border-0 bg-transparent p-0 shadow-none sm:max-w-[min(96vw,1400px)]">
          <DialogTitle className="sr-only">{name} photo</DialogTitle>
          <ZoomImage src={current.url} alt={name} />
          <button onClick={() => setFull(false)} className="absolute top-3 right-3 rounded-full bg-card p-2" aria-label="Close">
            <X className="size-4" />
          </button>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Stage({ item, name }: { item: GalleryItem; name: string }) {
  if (item.kind === "spin360" && item.frames?.length) return <Spin360 frames={item.frames} alt={name} />;
  if (item.kind === "owner_video" || item.kind === "template_video") {
    return <video key={item.url} src={item.url} poster={item.poster ?? undefined} controls playsInline className="aspect-[4/3] w-full bg-foreground object-contain" />;
  }
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={item.url} alt={item.caption ?? name} className="aspect-[4/3] w-full object-cover" />;
}

function ZoomImage({ src, alt }: { src: string; alt: string }) {
  const [zoom, setZoom] = useState(false);
  const [origin, setOrigin] = useState("50% 50%");
  return (
    <div
      className={cn("relative overflow-hidden rounded-[1.5rem] bg-foreground", zoom ? "cursor-zoom-out" : "cursor-zoom-in")}
      onClick={() => setZoom((z) => !z)}
      onPointerMove={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        setOrigin(`${((e.clientX - r.left) / r.width) * 100}% ${((e.clientY - r.top) / r.height) * 100}%`);
      }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt={alt} className="max-h-[86dvh] w-full object-contain transition-transform duration-300" style={{ transform: zoom ? "scale(2.2)" : "scale(1)", transformOrigin: origin }} />
      {!zoom ? (
        <span className="absolute bottom-3 left-3 flex items-center gap-1 rounded-full bg-card/90 px-3 py-1 text-xs">
          <ZoomIn className="size-3.5" /> Click to zoom
        </span>
      ) : null}
    </div>
  );
}

/** Drag (or swipe) horizontally to step through a 360 image sequence. */
function Spin360({ frames, alt }: { frames: string[]; alt: string }) {
  const [frame, setFrame] = useState(0);
  const start = useRef<{ x: number; f: number } | null>(null);
  const onMove = useCallback(
    (x: number) => {
      if (!start.current) return;
      const delta = Math.round((x - start.current.x) / 12);
      setFrame((((start.current.f - delta) % frames.length) + frames.length) % frames.length);
    },
    [frames.length],
  );
  return (
    <div
      className="relative aspect-[4/3] w-full cursor-grab touch-pan-y select-none active:cursor-grabbing"
      onPointerDown={(e) => {
        start.current = { x: e.clientX, f: frame };
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => onMove(e.clientX)}
      onPointerUp={() => (start.current = null)}
      role="img"
      aria-label={`${alt}, 360 degree view, frame ${frame + 1} of ${frames.length}`}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={frames[frame]} alt="" draggable={false} className="size-full object-cover" />
      <span className="absolute right-4 bottom-4 rounded-full bg-card/90 px-3 py-1 text-xs tabular">
        {frame + 1}/{frames.length}
      </span>
    </div>
  );
}
