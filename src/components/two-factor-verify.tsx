"use client";
import { useActionState, useState } from "react";
import { verifyTwoFactor } from "@/lib/actions/two-factor";
import { Input } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit";

export function TwoFactorVerify({ next }: { next: string }) {
  const [state, action] = useActionState(verifyTwoFactor, undefined);
  const [backup, setBackup] = useState(false);
  return (
    <form action={action} className="grid gap-3">
      <input type="hidden" name="next" value={next} />
      {backup ? (
        <Input name="code" placeholder="xxxx-xxxx-xx" autoComplete="off" required autoFocus className="h-11 text-center font-mono" />
      ) : (
        <Input
          name="code"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={7}
          placeholder="000000"
          required
          autoFocus
          className="h-11 text-center font-mono text-lg tracking-[0.4em]"
        />
      )}
      {state?.error && <p className="text-xs text-destructive">{state.error}</p>}
      <SubmitButton>Verificar</SubmitButton>
      <button type="button" onClick={() => setBackup(!backup)} className="text-xs text-muted-foreground hover:text-foreground">
        {backup ? "Usar el código de la app" : "Usar un código de respaldo"}
      </button>
    </form>
  );
}
