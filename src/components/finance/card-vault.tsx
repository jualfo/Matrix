"use client";
import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { KeyRound, Lock, ShieldCheck } from "lucide-react";
import { forgetCardData, revealCard, saveCardData } from "@/lib/actions/cards";
import { groupNumber, type CardData } from "@/lib/finance/card";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/input";
import { TokenInput } from "@/components/ui/otp";
import { CopyButton } from "@/components/arc/copy-button/copy-button";

type Mode = "reveal" | "edit" | "forget";

function useCountdown(until: number | null) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!until) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [until]);
  return until ? Math.max(0, until - now) : 0;
}

/**
 * Bóveda de una tarjeta: los datos completos solo se descifran con un código 2FA nuevo y se ven
 * 15 minutos; al vencer (o al cerrar) se borran de la pantalla y de la memoria del navegador.
 */
export function CardVault({ id, name, last4, hasData }: { id: string; name: string; last4: string | null; hasData: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<Mode>(hasData ? "reveal" : "edit");
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [revealed, setShown] = useState<{ data: CardData; expiresAt: number } | null>(null);
  const [pending, start] = useTransition();
  const left = useCountdown(revealed?.expiresAt ?? null);
  // Al vencer los 15 minutos los datos dejan de pintarse (y se borran al cerrar).
  const shown = revealed && left > 0 ? revealed : null;


  function reset(next: boolean) {
    setOpen(next);
    if (!next) {
      setShown(null);
      setCode("");
      setError(null);
      setMode(hasData ? "reveal" : "edit");
    }
  }

  const mm = String(Math.floor(left / 60000)).padStart(2, "0");
  const ss = String(Math.floor((left % 60000) / 1000)).padStart(2, "0");

  return (
    <Dialog open={open} onOpenChange={reset}>
      <DialogTrigger asChild>
        <Button size="sm" variant="ghost" className="text-muted-foreground">
          {hasData ? <Lock /> : <KeyRound />} {hasData ? "Ver datos" : "Guardar datos"}
        </Button>
      </DialogTrigger>
      <DialogContent title={`${name}${last4 ? ` ··${last4}` : ""}`} description="Datos cifrados. Para verlos o cambiarlos se pide tu código de verificación cada vez.">
        {shown ? (
          <div className="grid gap-3">
            <div className="flex items-center gap-2 rounded-md bg-success/10 px-3 py-2 text-xs text-success">
              <ShieldCheck className="size-4" /> Visible {mm}:{ss} más. Luego se ocultan solos.
            </div>
            <Row label="Número" value={groupNumber(shown.data.number)} copy={shown.data.number} mono />
            {shown.data.nameOnCard && <Row label="Nombre en la tarjeta" value={shown.data.nameOnCard} />}
            <div className="grid grid-cols-2 gap-3">
              {shown.data.expiry && <Row label="Vence" value={shown.data.expiry} mono />}
              {shown.data.cvv && <Row label="CVV" value={shown.data.cvv} mono />}
            </div>
            {shown.data.bankPhone && <Row label="Teléfono del banco" value={shown.data.bankPhone} />}
            {shown.data.notes && <Row label="Notas" value={shown.data.notes} />}
            <div className="flex flex-wrap justify-between gap-2 pt-1">
              <Button size="sm" variant="ghost" onClick={() => { setShown(null); setMode("edit"); }}>
                Cambiar datos
              </Button>
              <Button size="sm" variant="secondary" onClick={() => setShown(null)}>
                Ocultar ya
              </Button>
            </div>
          </div>
        ) : (
          <form
            className="grid gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              setError(null);
              const fd = new FormData(e.currentTarget);
              fd.set("code", code);
              start(async () => {
                if (mode === "reveal") {
                  const r = await revealCard(id, code);
                  if (r.ok) setShown({ data: r.data, expiresAt: r.expiresAt });
                  else setError(r.error);
                } else if (mode === "edit") {
                  const r = await saveCardData(id, fd);
                  if (r.ok) {
                    reset(false);
                    router.refresh();
                  } else setError(r.error);
                } else {
                  const r = await forgetCardData(id, code);
                  if (r.ok) {
                    reset(false);
                    router.refresh();
                  } else setError(r.error);
                }
                setCode("");
              });
            }}
          >
            {mode === "edit" && (
              <div className="grid gap-3">
                <Field label="Número de la tarjeta">
                  <Input name="number" inputMode="numeric" autoComplete="off" required placeholder="0000 0000 0000 0000" />
                </Field>
                <Field label="Nombre como aparece en la tarjeta">
                  <Input name="nameOnCard" autoComplete="off" />
                </Field>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Vence (MM/AA)">
                    <Input name="expiry" placeholder="08/29" autoComplete="off" />
                  </Field>
                  <Field label="CVV">
                    <Input name="cvv" inputMode="numeric" maxLength={4} autoComplete="off" />
                  </Field>
                </div>
                <Field label="Teléfono del banco">
                  <Input name="bankPhone" autoComplete="off" />
                </Field>
                <Field label="Notas">
                  <Textarea name="notes" rows={2} />
                </Field>
                <p className="text-[11px] text-muted-foreground">El PIN no se guarda aquí. Todo lo demás queda cifrado y solo se descifra con tu código.</p>
              </div>
            )}
            {mode === "forget" && <p className="text-sm">Se borrarán el número, el vencimiento y el CVV. La tarjeta sigue en tus cuentas con sus 4 últimos dígitos.</p>}
            <TokenInput value={code} onChange={setCode} autoFocus={mode !== "edit"} />
            {error && <p className="text-xs text-destructive" role="alert">{error}</p>}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex gap-1">
                {hasData && mode !== "reveal" && (
                  <Button type="button" size="sm" variant="ghost" onClick={() => setMode("reveal")}>
                    Volver
                  </Button>
                )}
                {hasData && mode === "reveal" && (
                  <>
                    <Button type="button" size="sm" variant="ghost" onClick={() => setMode("edit")}>
                      Cambiar
                    </Button>
                    <Button type="button" size="sm" variant="ghost" className="text-destructive" onClick={() => setMode("forget")}>
                      Borrar datos
                    </Button>
                  </>
                )}
              </div>
              <Button disabled={pending || code.length !== 6} variant={mode === "forget" ? "destructive" : "default"}>
                {pending ? "Comprobando…" : mode === "reveal" ? "Ver 15 minutos" : mode === "edit" ? "Guardar cifrado" : "Borrar datos"}
              </Button>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}

function Row({ label, value, copy, mono }: { label: string; value: string; copy?: string; mono?: boolean }) {
  return (
    <div className="grid gap-1">
      <span className="text-[11px] text-muted-foreground">{label}</span>
      <div className="flex items-center gap-2">
        <span className={`min-w-0 flex-1 break-all text-sm ${mono ? "font-mono tracking-wide" : ""}`}>{value}</span>
        <CopyButton value={copy ?? value} label="Copiar" iconOnly variant="plain" />
      </div>
    </div>
  );
}
