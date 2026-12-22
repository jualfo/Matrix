"use client";
import { useRef } from "react";
import { EmojiButton, insertAtCursor } from "./emoji-button";

/** Textarea con botón de emojis en la esquina (para campos de texto libre). */
export function EmojiTextarea(props: React.ComponentProps<"textarea">) {
  const ref = useRef<HTMLTextAreaElement>(null);
  return (
    <div className="relative w-full min-w-0">
      <textarea {...props} ref={ref} className={`${props.className ?? ""} pr-10`} />
      <EmojiButton className="!absolute bottom-1.5 right-2.5" onPick={(e) => ref.current && insertAtCursor(ref.current, e)} />
    </div>
  );
}
