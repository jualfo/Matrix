"use client";
import { FormError } from "@/components/ui/form-error";
import { PhoneInput } from "@/components/arc/phone-input/phone-input";
import { useActionState, useState } from "react";
import { RncLookup, type RncHit } from "./rnc-lookup";
import { saveClient } from "@/lib/actions/billing";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit";
import type { Client } from "@/db/schema";
import { Checkbox } from "@/components/ui/checkbox";

export function ClientForm({ client }: { client?: Client }) {
  const [state, action] = useActionState(saveClient, undefined);
  const fe = state?.fieldErrors ?? {};
  const [name, setName] = useState(client?.name ?? "");
  const [rnc, setRnc] = useState(client?.rnc ?? "");
  const [kind, setKind] = useState<string>(client?.kind ?? "company");
  const [picked, setPicked] = useState<RncHit | null>(null);
  const pick = (h: RncHit) => {
    setPicked(h);
    setName(titleCase(h.name));
    setRnc(h.rnc);
    if (kind !== "government") setKind(h.rnc.length === 11 ? "person" : "company");
  };
  return (
    <form action={action} className="grid gap-4">
      {client && <input type="hidden" name="id" value={client.id} />}
      <div className="grid gap-1.5">
        <RncLookup onPick={pick} />
        {picked && (
          <p className="text-xs text-muted-foreground">
            DGII: {picked.name}
            {picked.commercialName ? ` («${picked.commercialName}»)` : ""} · {picked.status ?? "—"} · régimen {picked.regime ?? "—"}
            {picked.status && picked.status !== "ACTIVO" && <span className="ml-1 text-warning">— no está activo; revisa antes de facturarle.</span>}
          </p>
        )}
      </div>
      <div className="grid gap-4 grid-cols-[repeat(auto-fit,minmax(min(100%,11rem),1fr))]">
        <Field label="Nombre o razón social">
          <Input name="name" value={name} onChange={(e) => setName(e.target.value)} required />
          {fe.name && <p className="text-xs text-destructive">{fe.name}</p>}
        </Field>
        <Field label="RNC o cédula">
          <Input name="rnc" value={rnc} onChange={(e) => setRnc(e.target.value)} inputMode="numeric" placeholder="101000000" />
          {fe.rnc && <p className="text-xs text-destructive">{fe.rnc}</p>}
        </Field>
        <Field label="Tipo">
          <Select name="kind" value={kind} onChange={(e) => setKind(e.target.value)}>
            <option value="company">Empresa</option>
            <option value="person">Persona</option>
            <option value="government">Gobierno</option>
            <option value="foreign">Extranjero</option>
          </Select>
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Correo de facturación">
          <Input name="email" type="email" defaultValue={client?.email ?? ""} />
          {fe.email && <p className="text-xs text-destructive">{fe.email}</p>}
        </Field>
        <Field label="Copias (CC)" hint="Separadas por comas">
          <Input name="ccEmails" defaultValue={client?.ccEmails ?? ""} />
        </Field>
        <Field label="Teléfono">
          <PhoneInput name="phone" label="Teléfono" hideLabel defaultCountry="DO" preferredCountries={["DO","US","ES"]} defaultValue={client?.phone ?? ""} />
        </Field>
      </div>
      <div className="grid gap-4 grid-cols-[repeat(auto-fit,minmax(min(100%,11rem),1fr))]">
        <Field label="Dirección">
          <Input name="address" defaultValue={client?.address ?? ""} />
        </Field>
        <Field label="Contacto">
          <Input name="contactName" defaultValue={client?.contactName ?? ""} />
        </Field>
        <Field label="Moneda">
          <Select name="currency" defaultValue={client?.currency ?? "DOP"}>
            <option value="DOP">DOP</option>
            <option value="USD">USD</option>
          </Select>
        </Field>
      </div>
      <label className="flex items-start gap-2 text-[13px]">
        <Checkbox name="withholds" defaultChecked={client?.withholds ?? false}  />
        <span>
          Es agente de retención
          <span className="block text-xs text-muted-foreground">Empresas y Estado que retienen ITBIS e ISR al pagarte. Matrix calcula lo retenido y lo que recibirás.</span>
        </span>
      </label>
      <Field label="Notas">
        <Textarea name="notes" defaultValue={client?.notes ?? ""} rows={2} />
      </Field>
      <FormError>{state?.error}</FormError>
      <div className="flex justify-end">
        <SubmitButton>{client ? "Guardar" : "Crear cliente"}</SubmitButton>
      </div>
    </form>
  );
}

/** «EMPRESA EJEMPLO SRL» → «Empresa Ejemplo SRL» (siglas societarias en mayúsculas). */
function titleCase(v: string) {
  const keep = new Set(["SRL", "SA", "SAS", "EIRL", "S.R.L.", "S.A.", "S.A.S.", "E.I.R.L.", "RD", "CXA", "C.X.A."]);
  return v
    .toLowerCase()
    .split(/\s+/)
    .map((w) => (keep.has(w.toUpperCase()) ? w.toUpperCase() : w.charAt(0).toUpperCase() + w.slice(1)))
    .join(" ");
}
