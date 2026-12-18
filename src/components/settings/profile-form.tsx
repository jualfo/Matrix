"use client";
import { FormError } from "@/components/ui/form-error";
import { useActionState } from "react";
import { updateProfile } from "@/lib/actions/settings";
import { Field, Input, Select } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit";

const ZONES = ["America/Santo_Domingo", "America/New_York", "America/Bogota", "America/Mexico_City", "Europe/Madrid", "UTC"];

export function ProfileForm({ name, email, timezone }: { name: string; email: string; timezone: string }) {
  const [state, action] = useActionState(updateProfile, undefined);
  return (
    <form action={action} className="grid max-w-md gap-4">
      <Field label="Nombre">
        <Input name="name" defaultValue={name} required />
      </Field>
      <Field label="Correo" hint="Viene de tu cuenta de Google o GitHub.">
        <Input value={email} disabled readOnly />
      </Field>
      <Field label="Zona horaria">
        <Select name="timezone" defaultValue={timezone}>
          {ZONES.map((z) => (
            <option key={z}>{z}</option>
          ))}
        </Select>
      </Field>
      <FormError>{state?.error}</FormError>
      {state?.ok && <p className="text-xs text-success">Guardado.</p>}
      <div>
        <SubmitButton>Guardar</SubmitButton>
      </div>
    </form>
  );
}
