"use client";
import { useState, useTransition } from "react";
import { Check, Copy, Eye, EyeOff, KeyRound, Loader2, Lock, Server, StickyNote, Terminal, Trash2, Code2 } from "lucide-react";
import { confirmStepUp, deleteVaultItem, revealVaultItem, type RevealResult } from "@/lib/actions/vault";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { timeAgo } from "@/lib/utils";
import type { VaultKind } from "@/db/schema";

const ICON: Record<VaultKind, typeof KeyRound> = { password: Lock, server: Server, api_key: Code2, ssh_key: Terminal, note: StickyNote };

type Item = {
  id: string;
  kind: VaultKind;
  name: string;
  username: string | null;
  url: string | null;
  tags: string[];
  hasNotes: boolean;
  lastRevealedAt: Date | null;
  updatedAt: Date;
  projectName: string | null;
  projectColor: string | null;
};

export function VaultList({ items }: { items: Item[] }) {
  const [deleting, setDeleting] = useState<Item | null>(null);
  const [saving, startDelete] = useTransition();
  const [revealed, setRevealed] = useState<Record<string, { secret: string; notes: string | null }>>({});
  const [pending, setPending] = useState<string | null>(null);
  const [stepUpFor, setStepUpFor] = useState<{ id: string; then: "reveal" | "copy" | "delete" } | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function run(id: string, then: "reveal" | "copy") {
    if (then === "reveal" && revealed[id]) {
      setRevealed((s) => {
        const next = { ...s };
        delete next[id];
        return next;
      });
      return;
    }
    setPending(id);
    setError(null);
    const r: RevealResult = revealed[id] ?? (await revealVaultItem(id));
    setPending(null);
    if ("stepUp" in r) return setStepUpFor({ id, then });
    if ("error" in r) return setError((r as { error: string }).error);
    if (!("secret" in r)) return;
    if (then === "reveal") setRevealed((s) => ({ ...s, [id]: r }));
    if (then === "copy") {
      await navigator.clipboard.writeText(r.secret);
      setCopied(id);
      setTimeout(() => setCopied(null), 1500);
      // Limpia el portapapeles a los 30 s si sigue teniendo el secreto.
      setTimeout(async () => {
        try {
          if ((await navigator.clipboard.readText()) === r.secret) await navigator.clipboard.writeText("");
        } catch {}
      }, 30000);
    }
  }

  return (
    <>
      {error && <p className="mb-3 text-xs text-destructive">{error}</p>}
      <Card className="divide-y divide-border">
        {items.map((i) => {
          const Icon = ICON[i.kind];
          const r = revealed[i.id];
          return (
            <div key={i.id} className="grid grid-cols-1 gap-2 p-3">
              <div className="flex min-w-0 items-center gap-2 lg:gap-3">
                <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-muted">
                  <Icon className="size-4 text-muted-foreground" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="wrap-anywhere text-[13px] font-medium">{i.name}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {[i.username, i.url].filter(Boolean).join(" · ") || "—"}
                  </p>
                </div>
                <div className="hidden max-w-[28%] flex-wrap items-center gap-1.5 wrap-anywhere lg:flex">
                  {i.projectName && (
                    <span className="flex items-center gap-1 rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">
                      <span className="size-1.5 rounded-full" style={{ background: i.projectColor ?? undefined }} />
                      {i.projectName}
                    </span>
                  )}
                  {i.tags.map((t) => (
                    <span key={t} className="rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">
                      {t}
                    </span>
                  ))}
                </div>
                <span className="hidden w-24 text-right text-[11px] text-muted-foreground lg:block" title="Último acceso">
                  {i.lastRevealedAt ? timeAgo(new Date(i.lastRevealedAt)) : "Nunca visto"}
                </span>
                <div className="flex gap-0.5">
                  <Button variant="ghost" size="icon-sm" onClick={() => run(i.id, "reveal")} aria-label={r ? "Ocultar" : "Ver"}>
                    {pending === i.id ? <Loader2 className="animate-spin" /> : r ? <EyeOff /> : <Eye />}
                  </Button>
                  <Button variant="ghost" size="icon-sm" onClick={() => run(i.id, "copy")} aria-label="Copiar">
                    {copied === i.id ? <Check className="text-success" /> : <Copy />}
                  </Button>
                  <Button variant="ghost" size="icon-sm" className="text-muted-foreground hover:text-destructive"
                    onClick={() => setDeleting(i)} aria-label={`Eliminar ${i.name}`}>
                    <Trash2 />
                  </Button>
                </div>
              </div>
              {r && (
                <div className="grid min-w-0 grid-cols-1 gap-1.5 sm:ml-11">
                  <pre className="overflow-x-auto whitespace-pre-wrap break-all rounded-md border border-border bg-muted/50 p-2 font-mono text-xs">{r.secret}</pre>
                  {r.notes && <p className="whitespace-pre-wrap text-xs text-muted-foreground">{r.notes}</p>}
                </div>
              )}
            </div>
          );
        })}
      </Card>
      <Dialog open={!!deleting} onOpenChange={open => { if (!open && !saving) setDeleting(null); }}>
        <DialogContent title="Eliminar del Vault" description={`Se eliminará «${deleting?.name ?? ""}». Esta acción no se puede deshacer.`}>
          <div className="flex justify-end gap-2">
            <Button variant="outline" disabled={saving} onClick={() => setDeleting(null)}>Cancelar</Button>
            <Button variant="destructive" disabled={saving} onClick={() => {
              if (!deleting) return;
              const id = deleting.id;
              startDelete(async () => {
                setError(null);
                try {
                  const fd = new FormData();
                  fd.set("id", id);
                  const result = await deleteVaultItem(fd);
                  if (result.stepUp) setStepUpFor({ id, then: "delete" });
                } catch {
                  setError("No se pudo eliminar el elemento.");
                } finally {
                  setDeleting(null);
                }
              });
            }}>{saving ? "Eliminando…" : "Eliminar"}</Button>
          </div>
        </DialogContent>
      </Dialog>
      <StepUpDialog
        open={!!stepUpFor}
        onClose={() => setStepUpFor(null)}
        onConfirmed={() => {
          const s = stepUpFor;
          setStepUpFor(null);
          if (s?.then === "delete") setDeleting(items.find(item => item.id === s.id) ?? null);
          else if (s) run(s.id, s.then);
        }}
      />
    </>
  );
}

function StepUpDialog({ open, onClose, onConfirmed }: { open: boolean; onClose: () => void; onConfirmed: () => void }) {
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent title="Confirma que eres tú" description="Escribe el código de tu app de autenticación. Valdrá 15 minutos." className="max-w-sm">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            start(async () => {
              const r = await confirmStepUp(code);
              if (!r.ok) return setError(r.error ?? "Código incorrecto.");
              setCode("");
              setError(null);
              onConfirmed();
            });
          }}
          className="grid gap-3"
        >
          <Input
            value={code}
            onChange={(e) => setCode(e.target.value)}
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={7}
            placeholder="000000"
            autoFocus
            className="h-11 text-center font-mono text-lg tracking-[0.4em]"
          />
          {error && <p className="text-xs text-destructive">{error}</p>}
          <Button type="submit" disabled={pending}>
            {pending && <Loader2 className="animate-spin" />} Confirmar
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
