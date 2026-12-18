"use client";
import { useActionState, useState } from "react";
import { Check, Paperclip, Send } from "lucide-react";
import { sendComposed } from "@/lib/actions/mail";
import { Input, Select, Textarea } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit";

export type ComposerDefaults = {
  accountId?: string;
  to?: string;
  cc?: string;
  subject?: string;
  body?: string;
  inReplyTo?: string;
  references?: string;
  threadId?: string;
};

export function Composer({ accounts, defaults = {} }: { accounts: { id: string; email: string; label: string; isDefault: boolean }[]; defaults?: ComposerDefaults }) {
  const [state, action] = useActionState(sendComposed, undefined);
  const [files, setFiles] = useState<string[]>([]);
  const [showCc, setShowCc] = useState(!!defaults.cc);
  if (state?.ok) {
    return (
      <p className="flex items-center gap-2 rounded-lg border border-success/30 bg-success/10 px-3 py-2 text-sm text-success">
        <Check className="size-4" /> Enviado.
      </p>
    );
  }
  const defaultAccount = defaults.accountId ?? accounts.find((a) => a.isDefault)?.id ?? accounts[0]?.id;
  return (
    <form action={action} className="grid gap-2">
      {defaults.inReplyTo && <input type="hidden" name="inReplyTo" value={defaults.inReplyTo} />}
      {defaults.references && <input type="hidden" name="references" value={defaults.references} />}
      {defaults.threadId && <input type="hidden" name="threadId" value={defaults.threadId} />}
      <div className="grid grid-cols-[4rem_1fr] items-center gap-2">
        <span className="text-xs text-muted-foreground">De</span>
        <Select name="accountId" defaultValue={defaultAccount}>
          {accounts.map((a) => (
            <option key={a.id} value={a.id}>
              {a.label} · {a.email}
            </option>
          ))}
        </Select>
        <span className="text-xs text-muted-foreground">Para</span>
        <div className="flex gap-2">
          <Input name="to" defaultValue={defaults.to} required placeholder="correo@ejemplo.com, otro@ejemplo.com" />
          {!showCc && (
            <button type="button" onClick={() => setShowCc(true)} className="text-xs text-muted-foreground hover:text-foreground">
              CC
            </button>
          )}
        </div>
        {showCc && (
          <>
            <span className="text-xs text-muted-foreground">CC</span>
            <Input name="cc" defaultValue={defaults.cc} />
          </>
        )}
        <span className="text-xs text-muted-foreground">Asunto</span>
        <Input name="subject" defaultValue={defaults.subject} />
      </div>
      <Textarea name="body" defaultValue={defaults.body} rows={12} className="font-sans" placeholder="Escribe tu mensaje…" />
      {state?.error && <p className="text-xs text-destructive">{state.error}</p>}
      <div className="flex items-center gap-2">
        <label className="flex cursor-pointer items-center gap-1.5 rounded-md border border-border px-2.5 py-1.5 text-xs text-muted-foreground hover:bg-accent">
          <Paperclip className="size-3.5" /> Adjuntar
          <input type="file" name="files" multiple className="sr-only" onChange={(e) => setFiles(Array.from(e.target.files ?? []).map((f) => f.name))} />
        </label>
        <span className="truncate text-xs text-muted-foreground">{files.join(", ")}</span>
        <SubmitButton className="ml-auto">
          <Send /> Enviar
        </SubmitButton>
      </div>
    </form>
  );
}
