"use client";
import { FormError } from "@/components/ui/form-error";
import { ColorField } from "@/components/ui/color";
import { useActionState, useState } from "react";
import { addImapAccount } from "@/lib/actions/mail";
import { Field, Input, Select } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit";

const PRESETS = {
  hostinger: { label: "Hostinger", imap: "imap.hostinger.com", smtp: "smtp.hostinger.com" },
  cpanel: { label: "cPanel / WHM (mail.tudominio)", imap: "", smtp: "" },
  cyberpanel: { label: "CyberPanel (mail.tudominio)", imap: "", smtp: "" },
  outlook: { label: "Outlook / Microsoft 365", imap: "outlook.office365.com", smtp: "smtp.office365.com" },
  otro: { label: "Otro", imap: "", smtp: "" },
} as const;

export function ImapForm() {
  const [state, action] = useActionState(addImapAccount, undefined);
  const [preset, setPreset] = useState<keyof typeof PRESETS>("hostinger");
  const [email, setEmail] = useState("");
  const domain = email.split("@")[1] ?? "";
  const p = PRESETS[preset];
  const imap = p.imap || (domain ? `mail.${domain}` : "");
  const smtp = p.smtp || (domain ? `mail.${domain}` : "");
  const smtpPort = preset === "outlook" ? 587 : 465;
  if (state?.ok) return <p className="text-sm text-success">Cuenta conectada.</p>;
  return (
    <form action={action} className="grid gap-4" autoComplete="off">
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Proveedor">
          <Select value={preset} onChange={(e) => setPreset(e.target.value as keyof typeof PRESETS)}>
            {Object.entries(PRESETS).map(([k, v]) => (
              <option key={k} value={k}>
                {v.label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Correo">
          <Input name="email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="info@gandercorp.com" />
        </Field>
        <Field label="Nombre visible">
          <Input name="label" required placeholder="Gander" />
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Usuario" hint="Normalmente el mismo correo">
          <Input name="username" placeholder={email || "usuario"} />
        </Field>
        <Field label="Contraseña">
          <Input name="password" type="password" required autoComplete="new-password" />
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-4">
        <Field label="Servidor IMAP">
          <Input name="imapHost" key={`i-${preset}-${domain}`} defaultValue={imap} required />
        </Field>
        <Field label="Puerto IMAP">
          <Input name="imapPort" type="number" defaultValue={993} required />
        </Field>
        <Field label="Servidor SMTP">
          <Input name="smtpHost" key={`s-${preset}-${domain}`} defaultValue={smtp} required />
        </Field>
        <Field label="Puerto SMTP">
          <Input name="smtpPort" key={`p-${preset}`} type="number" defaultValue={smtpPort} required />
        </Field>
      </div>
      <ColorField initial="#8b5cf6" />
      <FormError>{state?.error}</FormError>
      <div className="flex justify-end">
        <SubmitButton>Probar y conectar</SubmitButton>
      </div>
    </form>
  );
}
