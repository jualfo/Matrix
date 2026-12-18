"use client";
import { ConfirmDelete } from "@/components/ui/confirm-delete";
import { useEffect, useRef, useState, useTransition } from "react";
import { Archive, Loader2, MailOpen, Star, Trash2, Inbox } from "lucide-react";
import { markOpened, moveMail, setMailFlags } from "@/lib/actions/mail";
import { Button } from "@/components/ui/button";

export function MailActions({ id, starred, back, unread }: { unread: boolean; id: string; starred: boolean; back: string }) {
  const opened = useRef(false);
  useEffect(() => {
    if (opened.current) return;
    opened.current = true;
    if (unread) void markOpened(id).catch(() => {});
  }, [id, unread]);
  const [trash, setTrash] = useState(false);
  const [pending, start] = useTransition();
  return (
    <div className="flex flex-wrap items-center gap-1">
      <ConfirmDelete title="Mover a la papelera" open={trash} onClose={() => setTrash(false)}
        onConfirm={() => start(() => moveMail(id, "trash", back))} />
      {pending && <Loader2 className="size-4 animate-spin text-muted-foreground" />}
      <Button variant="ghost" size="sm" disabled={pending} onClick={() => start(() => moveMail(id, "archive", back))}>
        <Archive /> Archivar
      </Button>
      <Button variant="ghost" size="icon-sm" disabled={pending} aria-label="Destacar" onClick={() => start(() => setMailFlags(id, { starred: !starred }))}>
        <Star className={starred ? "fill-warning text-warning" : ""} />
      </Button>
      <Button variant="ghost" size="icon-sm" disabled={pending} aria-label="Marcar como no leído" onClick={() => start(() => setMailFlags(id, { read: false }))}>
        <MailOpen />
      </Button>
      <Button variant="ghost" size="icon-sm" disabled={pending} aria-label="Mover a la bandeja" onClick={() => start(() => moveMail(id, "inbox", back))}>
        <Inbox />
      </Button>
      <Button variant="ghost" size="icon-sm" disabled={pending} aria-label="Papelera" className="hover:text-destructive" onClick={() => setTrash(true)}>
        <Trash2 />
      </Button>
    </div>
  );
}
