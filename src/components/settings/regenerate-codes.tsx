"use client";
import { useActionState } from "react";
import { regenerateBackupCodes } from "@/lib/actions/two-factor";
import { Input } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit";
import { BackupCodes } from "@/components/backup-codes";

export function RegenerateCodes() {
  const [state, action] = useActionState(regenerateBackupCodes, undefined);
  if (state?.ok && state.codes) return <BackupCodes codes={state.codes} />;
  return (
    <form action={action} className="flex max-w-md flex-wrap items-center gap-2">
      <Input name="code" inputMode="numeric" maxLength={7} placeholder="Código 2FA actual" required className="w-44 font-mono" autoComplete="one-time-code" />
      <SubmitButton variant="secondary">Generar códigos nuevos</SubmitButton>
      {state?.error && <p className="w-full text-xs text-destructive">{state.error}</p>}
    </form>
  );
}
