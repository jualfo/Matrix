"use client";
import { FormError } from "@/components/ui/form-error";
import { TokenInput } from "@/components/ui/otp";
import { useActionState, useEffect, useState } from "react";
import Link from "next/link";
import { Check, Copy, Loader2 } from "lucide-react";
import { confirmTotpSetup, startTotpSetup } from "@/lib/actions/two-factor";

import { SubmitButton } from "@/components/ui/submit";
import { Button } from "@/components/ui/button";
import { BackupCodes } from "./backup-codes";

export function TwoFactorSetup({ done }: { done: string }) {
  const [setup, setSetup] = useState<{ qr: string; manual: string } | { error: string } | null>(null);
  const [state, action] = useActionState(confirmTotpSetup, undefined);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    startTotpSetup().then(setSetup);
  }, []);

  if (state?.ok && state.codes) {
    return (
      <div className="grid gap-4">
        <p className="flex items-center gap-2 text-sm font-medium text-success">
          <Check className="size-4" /> Verificación en dos pasos activada
        </p>
        <BackupCodes codes={state.codes} />
        <Button asChild>
          <Link href={done}>Ya los guardé, continuar</Link>
        </Button>
      </div>
    );
  }

  if (!setup) {
    return (
      <div className="flex justify-center py-10 text-muted-foreground">
        <Loader2 className="size-5 animate-spin" />
      </div>
    );
  }
  if ("error" in setup) return <p className="text-sm text-destructive">{setup.error}</p>;

  return (
    <form action={action} className="grid gap-4">
      <ol className="grid gap-1 text-xs text-muted-foreground">
        <li>1. Abre Google Authenticator, 1Password, Authy o similar.</li>
        <li>2. Escanea el código QR o escribe la clave.</li>
        <li>3. Introduce el código de 6 dígitos que aparece.</li>
      </ol>
      <div className="mx-auto rounded-lg bg-white p-2">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={setup.qr} alt="Código QR para la app de autenticación" width={180} height={180} />
      </div>
      <button
        type="button"
        onClick={() => {
          navigator.clipboard.writeText(setup.manual.replace(/\s/g, ""));
          setCopied(true);
        }}
        className="flex items-center justify-center gap-2 rounded-md border border-border px-3 py-2 font-mono text-[11px] tracking-wider text-muted-foreground hover:bg-accent"
      >
        {setup.manual}
        {copied ? <Check className="size-3.5 text-success" /> : <Copy className="size-3.5" />}
      </button>
      <TokenInput />
      <FormError>{state?.error}</FormError>
      <SubmitButton>Activar</SubmitButton>
    </form>
  );
}
