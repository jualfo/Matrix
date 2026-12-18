"use client";
import { useActionState } from "react";
import { inviteMember } from "@/lib/actions/team";
import { Field, Input, Select } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit";

export function InviteForm() {
  const [state, action] = useActionState(inviteMember, undefined);
  return (
    <form action={action} className="grid gap-3 sm:grid-cols-[1fr_10rem_auto] sm:items-end">
      <Field label="Correo (Google o GitHub)">
        <Input name="email" type="email" required />
      </Field>
      <Field label="Rol">
        <Select name="role" defaultValue="editor">
          <option value="admin">Admin</option>
          <option value="editor">Editor</option>
          <option value="viewer">Lectura</option>
        </Select>
      </Field>
      <SubmitButton>Invitar</SubmitButton>
      <label className="flex items-center gap-2 text-xs text-muted-foreground sm:col-span-3">
        <input type="checkbox" name="notify" defaultChecked /> Enviarle un correo con el enlace
      </label>
      {state?.error && <p className="text-xs text-destructive sm:col-span-3">{state.error}</p>}
      {state?.ok && <p className="text-xs text-success sm:col-span-3">Invitación guardada. Podrá entrar con ese correo.</p>}
    </form>
  );
}
