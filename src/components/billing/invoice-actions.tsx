"use client";
import { useActionState, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Lock, Mail, Pencil, RefreshCw, Send, Wallet } from "lucide-react";
import { addPayment, checkEcf, emailInvoice, issueInvoice, updateInvoiceDetails } from "@/lib/actions/billing";
import type { ActionState } from "@/lib/actions/result";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit";

export function IssueButton({ id, ecf }: { id: string; ecf: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="grid gap-1">
      <Button
        disabled={pending}
        onClick={() =>
          start(async () => {
            if (ecf && !confirm("Se firmará y enviará a la DGII. Después no se podrá editar. ¿Continuar?")) return;
            const r = await issueInvoice(id);
            if (r.error) setError(r.error);
            router.refresh();
          })
        }
      >
        {pending ? <Loader2 className="animate-spin" /> : <Send />} {ecf ? "Firmar y enviar a la DGII" : "Emitir"}
      </Button>
      {error && <p className="max-w-xs text-xs text-destructive">{error}</p>}
    </div>
  );
}

export function CheckEcfButton({ id }: { id: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <>
      <Button
        variant="outline"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const r = await checkEcf(id);
            setError(r.error ?? null);
            router.refresh();
          })
        }
      >
        {pending ? <Loader2 className="animate-spin" /> : <RefreshCw />} Consultar DGII
      </Button>
      {error && <p className="text-xs text-destructive">{error}</p>}
    </>
  );
}

export function PaymentDialog({ invoiceId, pending, currency, today }: { invoiceId: string; pending: number; currency: string; today: string }) {
  const [open, setOpen] = useState(false);
  const [state, action] = useActionState(async (p: ActionState, fd: FormData) => {
    const r = await addPayment(p, fd);
    if (r?.ok) setOpen(false);
    return r;
  }, undefined);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline">
          <Wallet /> Registrar cobro
        </Button>
      </DialogTrigger>
      <DialogContent title="Registrar cobro" description={`Pendiente: ${currency} ${pending.toLocaleString("es-DO", { minimumFractionDigits: 2 })}`}>
        <form action={action} className="grid gap-4">
          <input type="hidden" name="invoiceId" value={invoiceId} />
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Monto">
              <Input name="amount" type="number" step="0.01" defaultValue={pending} required />
            </Field>
            <Field label="Fecha">
              <Input name="paidOn" type="date" defaultValue={today} required />
            </Field>
            <Field label="Forma">
              <Select name="method" defaultValue="transferencia">
                <option value="transferencia">Transferencia</option>
                <option value="efectivo">Efectivo</option>
                <option value="cheque">Cheque</option>
                <option value="tarjeta">Tarjeta</option>
                <option value="otro">Otro</option>
              </Select>
            </Field>
            <Field label="Referencia">
              <Input name="reference" />
            </Field>
          </div>
          {state?.error && <p className="text-xs text-destructive">{state.error}</p>}
          <div className="flex justify-end">
            <SubmitButton>Guardar</SubmitButton>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function EmailDialog({
  id,
  to,
  cc,
  subject,
  body,
  accounts,
}: {
  id: string;
  to: string;
  cc: string;
  subject: string;
  body: string;
  accounts: { id: string; email: string; isDefault: boolean }[];
}) {
  const [open, setOpen] = useState(false);
  const [state, action] = useActionState(async (p: ActionState, fd: FormData) => {
    const r = await emailInvoice(p, fd);
    if (r?.ok) setOpen(false);
    return r;
  }, undefined);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline">
          <Mail /> Enviar por correo
        </Button>
      </DialogTrigger>
      <DialogContent title="Enviar al cliente" description="Se adjuntan el PDF y, si es e-CF, el XML firmado." className="max-w-xl">
        {accounts.length === 0 ? (
          <p className="text-sm text-muted-foreground">Conecta una cuenta en Correo › Cuentas para enviar desde Matrix.</p>
        ) : (
          <form action={action} className="grid gap-3">
            <input type="hidden" name="id" value={id} />
            <Field label="Desde">
              <Select name="accountId" defaultValue={accounts.find((a) => a.isDefault)?.id}>
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.email}
                  </option>
                ))}
              </Select>
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Para">
                <Input name="to" defaultValue={to} required />
              </Field>
              <Field label="CC">
                <Input name="cc" defaultValue={cc} />
              </Field>
            </div>
            <Field label="Asunto">
              <Input name="subject" defaultValue={subject} required />
            </Field>
            <Field label="Mensaje">
              <Textarea name="body" defaultValue={body} rows={6} />
            </Field>
            {state?.error && <p className="text-xs text-destructive">{state.error}</p>}
            <div className="flex justify-end">
              <SubmitButton>
                <Send /> Enviar
              </SubmitButton>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}

/** Editar lo que no forma parte del comprobante fiscal de una factura ya emitida. */
export function InvoiceDetailsDialog({
  inv,
  projects,
}: {
  inv: { id: string; encf: string | null; projectId: string | null; notes: string | null; terms: string | null; paymentInfo: string | null; reminders: boolean; dueDate: string | null; issueDate: string; kind: "invoice" | "quote" };
  projects: { id: string; name: string }[];
}) {
  const [open, setOpen] = useState(false);
  const [state, action] = useActionState(async (p: ActionState, fd: FormData) => {
    const r = await updateInvoiceDetails(p, fd);
    if (r?.ok) setOpen(false);
    return r;
  }, undefined);
  const fiscal = !!inv.encf;
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline">
          <Pencil /> Editar detalles
        </Button>
      </DialogTrigger>
      <DialogContent
        title="Editar detalles"
        description={fiscal ? "Puedes cambiar todo lo que no va en el comprobante fiscal. Lo que la DGII ya recibió queda igual." : "Cambia los datos internos de este documento."}
        className="max-w-xl"
      >
        <form action={action} className="grid gap-4">
          <input type="hidden" name="id" value={inv.id} />
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Proyecto">
              <Select name="projectId" defaultValue={inv.projectId ?? ""}>
                <option value="">Sin proyecto</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </Select>
            </Field>
            {fiscal ? (
              <Field label="Fecha de pago" hint="Va en el e-CF firmado: no se cambia">
                <Input value={inv.dueDate ?? "Contado"} disabled readOnly />
              </Field>
            ) : (
              <Field label={inv.kind === "quote" ? "Válida hasta" : "Fecha de pago"}>
                <Input type="date" name="dueDate" defaultValue={inv.dueDate ?? ""} min={inv.issueDate} />
              </Field>
            )}
          </div>
          <Field label="Notas" hint="Salen en el PDF">
            <Textarea name="notes" defaultValue={inv.notes ?? ""} rows={3} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Términos y condiciones">
              <Textarea name="terms" defaultValue={inv.terms ?? ""} rows={3} />
            </Field>
            <Field label="Datos para el pago">
              <Textarea name="paymentInfo" defaultValue={inv.paymentInfo ?? ""} rows={3} placeholder="Banco · Cuenta · Titular" />
            </Field>
          </div>
          {inv.kind === "invoice" && (
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="reminders" defaultChecked={inv.reminders} className="size-4" /> Enviar recordatorios de cobro
            </label>
          )}
          {fiscal && (
            <p className="flex items-start gap-2 rounded-md bg-muted/50 p-2.5 text-xs text-muted-foreground">
              <Lock className="mt-0.5 size-3.5 shrink-0" />
              Cliente, RNC, fechas, líneas, montos, ITBIS y e-NCF ya están en el comprobante que recibió la DGII. Para corregirlos se emite una nota de crédito o de débito.
            </p>
          )}
          {state?.error && <p className="text-xs text-destructive">{state.error}</p>}
          <div className="flex justify-end">
            <SubmitButton>Guardar</SubmitButton>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
