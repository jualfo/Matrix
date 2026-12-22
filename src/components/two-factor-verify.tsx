"use client";
import { FormError } from "@/components/ui/form-error";
import { TokenInput } from "@/components/ui/otp";
import { useActionState, useState } from "react";
import { verifyTwoFactor } from "@/lib/actions/two-factor";
import { Input } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit";
import { Button } from "@/components/ui/button";

export function TwoFactorVerify({ next }: { next: string }) {
  const [state, action] = useActionState(verifyTwoFactor, undefined);
  const [backup, setBackup] = useState(false);
  return (
    <form action={action} className="grid gap-3">
      <input type="hidden" name="next" value={next} />
      {backup ? (
        <Input name="code" placeholder="xxxx-xxxx-xx" autoComplete="off" required autoFocus className="h-11 text-center font-mono" />
      ) : (
        <TokenInput />
      )}
      <FormError>{state?.error}</FormError>
      <SubmitButton>Verificar</SubmitButton>
      <Button variant="ghost" size="sm" type="button" onClick={() => setBackup(!backup)} >
        {backup ? "Usar el código de la app" : "Usar un código de respaldo"}
      </Button>
    </form>
  );
}
