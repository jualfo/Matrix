"use client";

import { useRef, useState, useTransition, type ReactNode } from "react";
import { HoldToConfirm } from "@/components/arc/hold-to-confirm/hold-to-confirm";
import { Dialog, DialogContent } from "./dialog";
import { Button } from "./button";

export function ConfirmDelete({ open, title, detail, onClose, onConfirm }: {
  open: boolean; title: string; detail?: string; onClose: () => void; onConfirm: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={v => { if (!v) onClose(); }}>
      <DialogContent title={title} className="max-w-sm"
        description={detail ?? "Mantén pulsado el botón durante 1,2 segundos para confirmar. Suéltalo antes para cancelar."}>
        <div className="flex flex-wrap items-center justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose}>Cancelar</Button>
          <HoldToConfirm tone="danger" label="Mantén para confirmar" confirmedLabel="Confirmado"
            onConfirm={() => { onClose(); onConfirm(); }} />
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function DeleteForm({ action, title, className, children }: {
  action: (form: FormData) => Promise<unknown> | void; title: string; className?: string; children: ReactNode;
}) {
  const form = useRef<HTMLFormElement>(null);
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  return (
    <>
      <form ref={form} className={className} method="post" aria-busy={pending}
        onSubmit={e => { e.preventDefault(); if (!pending) setOpen(true); }}>
        {children}
      </form>
      <ConfirmDelete open={open} title={title} onClose={() => setOpen(false)} onConfirm={() => {
        if (!form.current || pending || !form.current.reportValidity()) return;
        const fd = new FormData(form.current);
        start(async () => { await action(fd); });
      }} />
    </>
  );
}
