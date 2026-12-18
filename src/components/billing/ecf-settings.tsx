"use client";
import { PhoneInput } from "@/components/arc/phone-input/phone-input";
import { useActionState, useState, useTransition } from "react";
import { CheckCircle2, Loader2, PlugZap, XCircle } from "lucide-react";
import { addSequence, saveBillingProfile, testDgii, uploadCertificate } from "@/lib/actions/billing";
import { ECF_LABELS, SALES_ECF_TYPES } from "@/lib/billing/ecf-xml";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit";
import { Button } from "@/components/ui/button";

type Profile = {
  rnc: string;
  razonSocial: string;
  nombreComercial: string;
  direccion: string;
  municipio: string;
  provincia: string;
  telefono: string;
  correo: string;
  website: string;
  actividadEconomica: string;
  retainItbisPct: number;
  retainIsrPct: number;
  dueDays: number;
  defaultTerms: string;
  paymentInfo: string;
  ecfEnvironment: string;
  firmaNombre: string;
  sello: boolean;
  selloCentro: string;
  hasLogo: boolean;
};

export function ProfileForm({ p }: { p: Profile }) {
  const [state, action] = useActionState(saveBillingProfile, undefined);
  return (
    <form action={action} className="grid gap-4">
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="RNC o cédula del emisor">
          <Input name="rnc" defaultValue={p.rnc} inputMode="numeric" required />
        </Field>
        <Field label="Razón social / nombre (como en la DGII)">
          <Input name="razonSocial" defaultValue={p.razonSocial} required />
        </Field>
        <Field label="Nombre comercial">
          <Input name="nombreComercial" defaultValue={p.nombreComercial} />
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Dirección">
          <Input name="direccion" defaultValue={p.direccion} required />
        </Field>
        <Field label="Municipio">
          <Input name="municipio" defaultValue={p.municipio} placeholder="Código DGII, ej. 010100" />
        </Field>
        <Field label="Provincia">
          <Input name="provincia" defaultValue={p.provincia} placeholder="Código DGII, ej. 010000" />
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-4">
        <Field label="Teléfono">
          <PhoneInput name="telefono" label="Teléfono" hideLabel defaultCountry="DO" preferredCountries={["DO","US","ES"]} defaultValue={p.telefono} />
        </Field>
        <Field label="Correo">
          <Input name="correo" defaultValue={p.correo} />
        </Field>
        <Field label="Web">
          <Input name="website" defaultValue={p.website} />
        </Field>
        <Field label="Actividad económica">
          <Input name="actividadEconomica" defaultValue={p.actividadEconomica} />
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-4">
        <Field label="Ambiente DGII">
          <Select name="ecfEnvironment" defaultValue={p.ecfEnvironment}>
            <option value="TesteCF">Pruebas (TesteCF)</option>
            <option value="CerteCF">Certificación (CerteCF)</option>
            <option value="eCF">Producción (eCF)</option>
          </Select>
        </Field>
        <Field label="ITBIS que te retienen" hint="Persona física con servicios: 100%">
          <Input name="retainItbisPct" type="number" defaultValue={p.retainItbisPct} />
        </Field>
        <Field label="ISR que te retienen" hint="Persona física: 10%">
          <Input name="retainIsrPct" type="number" defaultValue={p.retainIsrPct} />
        </Field>
        <Field label="Días para pagar">
          <Input name="dueDays" type="number" defaultValue={p.dueDays} />
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Términos por defecto">
          <Textarea name="defaultTerms" defaultValue={p.defaultTerms} rows={3} />
        </Field>
        <Field label="Datos de pago por defecto">
          <Textarea name="paymentInfo" defaultValue={p.paymentInfo} rows={3} placeholder="Banco Popular · Cuenta corriente 000000000 · Julio A. Jiménez" />
        </Field>
      </div>
      <fieldset className="grid gap-4 rounded-lg border border-border p-3">
        <legend className="px-1 text-xs font-medium text-muted-foreground">Factura impresa (PDF)</legend>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Firma (nombre manuscrito)" hint="Vacío: tu nombre y primer apellido">
            <Input name="firmaNombre" defaultValue={p.firmaNombre} placeholder="Julio Jiménez" />
          </Field>
          <Field label="Texto central del sello" hint="Vacío: municipio · R.D.">
            <Input name="selloCentro" defaultValue={p.selloCentro} maxLength={28} />
          </Field>
          <Field label="Logo (SVG)" hint={p.hasLogo ? "Ya tienes un logo propio; sube otro para cambiarlo" : "Sin subir: se usa el logo por defecto"}>
            <Input name="logo" type="file" accept=".svg,image/svg+xml" className="pt-1.5" />
          </Field>
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="sello" defaultChecked={p.sello} className="size-4" /> Estampar el sello azul junto a la firma
        </label>
      </fieldset>
      {state?.error && <p className="text-xs text-destructive">{state.error}</p>}
      {state?.ok && <p className="text-xs text-success">Guardado.</p>}
      <div className="flex justify-end">
        <SubmitButton>Guardar</SubmitButton>
      </div>
    </form>
  );
}

export function CertificateForm() {
  const [state, action] = useActionState(uploadCertificate, undefined);
  return (
    <form action={action} className="grid gap-3 grid-cols-[repeat(auto-fit,minmax(min(100%,11rem),1fr))] sm:items-end">
      <Field label="Certificado (.p12 / .pfx)">
        <Input name="file" type="file" accept=".p12,.pfx" required className="pt-1.5" />
      </Field>
      <Field label="Contraseña del certificado">
        <Input name="password" type="password" required autoComplete="off" />
      </Field>
      <SubmitButton>Subir</SubmitButton>
      {state?.error && <p className="text-xs text-destructive col-span-full">{state.error}</p>}
      {state?.ok && <p className="text-xs text-success col-span-full">Certificado guardado (cifrado).</p>}
    </form>
  );
}

export function TestDgii() {
  const [pending, start] = useTransition();
  const [r, setR] = useState<{ ok: boolean; message: string } | null>(null);
  return (
    <div className="grid gap-2">
      <Button variant="outline" disabled={pending} onClick={() => start(async () => setR(await testDgii()))} className="w-fit">
        {pending ? <Loader2 className="animate-spin" /> : <PlugZap />} Probar conexión con la DGII
      </Button>
      {r && (
        <p className={`flex items-center gap-1.5 text-xs ${r.ok ? "text-success" : "text-destructive"}`}>
          {r.ok ? <CheckCircle2 className="size-3.5" /> : <XCircle className="size-3.5" />} {r.message}
        </p>
      )}
    </div>
  );
}

export function SequenceForm() {
  const [state, action] = useActionState(addSequence, undefined);
  return (
    <form action={action} className="grid gap-3 grid-cols-[repeat(auto-fit,minmax(min(100%,11rem),1fr))] sm:items-end">
      <Field label="Tipo">
        <Select name="type">
          {SALES_ECF_TYPES.map((t) => (
            <option key={t} value={t}>
              E{t} · {ECF_LABELS[t]}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Desde">
        <Input name="from" type="number" min={1} defaultValue={1} required />
      </Field>
      <Field label="Hasta">
        <Input name="to" type="number" min={1} required />
      </Field>
      <Field label="Vence">
        <Input name="expiresAt" type="date" required />
      </Field>
      <SubmitButton>Registrar</SubmitButton>
      {state?.error && <p className="text-xs text-destructive col-span-full">{state.error}</p>}
    </form>
  );
}
