"use client";
import { useState } from "react";
import { Smile } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/arc/popover/popover";
import { EmojiPicker } from "@/components/arc/emoji-picker/emoji-picker";

/** Botón de emojis (Arc emoji picker) para campos de texto. */
export function EmojiButton({ onPick, className }: { onPick: (emoji: string) => void; className?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button type="button" aria-label="Insertar emoji" className={className ?? "grid size-7 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground"}>
          <Smile className="size-4" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" side="top" style={{ padding: 0, zIndex: 80 }}>
        <EmojiPicker
          autoFocus
          searchPlaceholder="Buscar emoji"
          label="Emojis"
          storageKey="matrix-emoji"
          onSelect={(s, e) => {
            onPick(s.emoji);
            if (!("shiftKey" in e && e.shiftKey)) setOpen(false);
          }}
        />
      </PopoverContent>
    </Popover>
  );
}

/** Inserta texto en un input/textarea en el cursor y avisa a React (sirve con campos controlados y no controlados). */
export function insertAtCursor(el: HTMLInputElement | HTMLTextAreaElement, text: string) {
  const start = el.selectionStart ?? el.value.length;
  const end = el.selectionEnd ?? el.value.length;
  const next = el.value.slice(0, start) + text + el.value.slice(end);
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, "value")?.set?.call(el, next);
  el.dispatchEvent(new Event("input", { bubbles: true }));
  el.focus();
  el.setSelectionRange(start + text.length, start + text.length);
}
