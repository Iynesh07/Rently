"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Flag, ImagePlus, SendHorizonal } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { markMessagesReadAction, reportAction, sendMessageAction } from "@/app/actions/bookings";
import { uploadFile } from "@/components/uploads";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";

interface Msg {
  id: string;
  sender_id: string;
  content: string;
  attachments: string[];
  read_at: string | null;
  created_at: string;
}

export function Chat({ bookingId, viewerId, messages, closed }: { bookingId: string; viewerId: string; messages: Msg[]; closed: boolean }) {
  const router = useRouter();
  const [text, setText] = useState("");
  const [attachments, setAttachments] = useState<string[]>([]);
  const [pending, start] = useTransition();
  const list = useRef<HTMLDivElement>(null);
  const file = useRef<HTMLInputElement>(null);

  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight });
    if (messages.some((m) => m.sender_id !== viewerId && !m.read_at)) void markMessagesReadAction(bookingId);
  }, [messages, bookingId, viewerId]);

  useEffect(() => {
    if (closed) return;
    const t = setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, 8000);
    return () => clearInterval(t);
  }, [closed, router]);

  function send() {
    if (!text.trim()) return;
    start(async () => {
      const res = await sendMessageAction(bookingId, text, attachments);
      if (!res.ok) return void toast.error(res.error);
      setText("");
      setAttachments([]);
      router.refresh();
    });
  }

  return (
    <div className="mt-4">
      <div ref={list} className="flex max-h-96 flex-col gap-3 overflow-y-auto rounded-2xl bg-muted/50 p-4" aria-live="polite">
        {messages.length === 0 ? <p className="py-6 text-center text-sm text-muted-foreground">No messages yet. Say hello and agree on a handover time.</p> : null}
        {messages.map((m) => {
          const mine = m.sender_id === viewerId;
          return (
            <div key={m.id} className={cn("group flex max-w-[80%] flex-col gap-1", mine ? "self-end items-end" : "self-start items-start")}>
              <div className={cn("rounded-2xl px-4 py-2.5 text-sm leading-relaxed whitespace-pre-line", mine ? "rounded-br-md bg-foreground text-background" : "rounded-bl-md bg-card")}>{m.content}</div>
              {m.attachments.map((u) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img key={u} src={u} alt="Attachment" className="max-h-48 rounded-2xl" />
              ))}
              <span className="flex items-center gap-2 text-[11px] text-muted-foreground">
                {formatDateTime(m.created_at)}
                {mine && m.read_at ? " - Read" : ""}
                {!mine ? (
                  <button
                    className="opacity-0 transition group-hover:opacity-100"
                    aria-label="Report message"
                    onClick={async () => {
                      const res = await reportAction({ targetType: "message", targetId: m.id, reason: "abusive" });
                      toast[res.ok ? "success" : "error"](res.ok ? "Reported to Rently" : res.error);
                    }}
                  >
                    <Flag className="size-3" />
                  </button>
                ) : null}
              </span>
            </div>
          );
        })}
      </div>
      {closed ? (
        <p className="mt-3 text-sm text-muted-foreground">Chat is closed for cancelled bookings.</p>
      ) : (
        <div className="mt-3 flex items-end gap-2">
          <button type="button" onClick={() => file.current?.click()} className="flex size-11 shrink-0 items-center justify-center rounded-full border border-border bg-card" aria-label="Attach image">
            <ImagePlus className="size-4" strokeWidth={1.75} />
          </button>
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                send();
              }
            }}
            rows={1}
            maxLength={2000}
            placeholder={attachments.length ? `${attachments.length} image attached - add a message` : "Write a message"}
            className="min-h-11 flex-1 resize-none rounded-2xl border border-input bg-card px-4 py-2.5 text-sm outline-none focus-visible:ring-[3px] focus-visible:ring-ring/40"
          />
          <Button size="icon" onClick={send} disabled={pending || !text.trim()} aria-label="Send">
            <SendHorizonal strokeWidth={1.75} />
          </Button>
          <input
            ref={file}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            hidden
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              const res = await uploadFile({ kind: "chat", bookingId }, f);
              if (res.ok) setAttachments((a) => [...a, res.path as string]);
              else toast.error(res.error);
            }}
          />
        </div>
      )}
    </div>
  );
}
