"use client";
import { useActionState, useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, ExternalLink, FilePlus2, Pause, Pencil, Play, Repeat, RotateCcw, ScanLine, SkipForward, Trash2 } from "lucide-react";
import Link from "next/link";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { FormError } from "@/components/ui/form-error";
import { FileDropzone } from "@/components/arc/file-dropzone/file-dropzone";
import SegmentedControl from "@/components/arc/segmented-control/segmented-control";
import type { ActionState } from "@/lib/actions/result";
import { deletePayable, deleteRecurring, markPayablePaid, markPayableUnpaid, savePayable, saveRecurring, setRecurringActive, skipPayable } from "@/lib/actions/payables";
import type { AccountOpt } from "./forms";

export type PayOpts = { expenseCats: string[]; homeExpenseCats: string[]; types: Record<string, string>; methods: Record<string, string>; projects: { id: string; name: string }[]; accounts: AccountOpt[]; today: string; usdRate: number | null };

export type PayableRow = {
  id: string;
  source: "bill" | "recurring";
  description: string;
  category: string;
  amount: number;
  amountLabel: string;
  currency: "DOP" | "USD";
  scope: "business" | "personal";
  supplierName: string | null;
  supplierRnc: string | null;
  ncf: string | null;
  itbis: number;
  expenseType: string | null;
  projectId: string | null;
  accountId: string | null;
  accountName: string | null;
  issueDate: string | null;
  dueDate: string;
  dueLabel: string;
  dueTone: "danger" | "warning" | "neutral";
  status: "pending" | "paid" | "skipped";
  paidAt: string | null;
  receiptFileId: string | null;
  notes: string | null;
};

export type RecurringRow = {
  id: string;
  description: string;
  category: string;
  amount: number;
  amountLabel: string;
  currency: "DOP" | "USD";
  scope: "business" | "personal";
  supplierName: string | null;
  supplierRnc: string | null;
  expenseType: string | null;
  projectId: string | null;
  accountId: string | null;
  accountName: string | null;
  frequency: "weekly" | "biweekly" | "monthly" | "quarterly" | "yearly";
  frequencyLabel: string;
  startDate: string;
  nextDue: string;
  endDate: string | null;
  leadDays: number;
  active: boolean;
  notes: string | null;
};

function useClose(state: ActionState, close: () => void) {
  const router = useRouter();
  useEffect(() => {
    if (state?.ok) {
      close();
      router.refresh();
    }
  }, [state, close, router]);
}

function AccountSelect({ name, accounts, scope, value, label = "Cuenta" }: { name: string; accounts: AccountOpt[]; scope: "business" | "personal"; value?: string | null; label?: string }) {
  return (
    <Field label={label}>
      <Select name={name} defaultValue={value ?? ""}>
        <option value="">—</option>
        {accounts
          .filter((a) => a.scope === "shared" || a.scope === scope)
          .map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
              {a.last4 ? ` ··${a.last4}` : ""}
            </option>
          ))}
      </Select>
    </Field>
  );
}

/** Campos comunes de factura y de gasto recurrente: ámbito, categoría, proveedor, 606, proyecto, cuenta. */
function ExpenseFields({ o, scope, setScope, v }: { o: PayOpts; scope: "business" | "personal"; setScope: (s: "business" | "personal") => void; v?: Partial<PayableRow & RecurringRow> }) {
  const cats = scope === "business" ? o.expenseCats : o.homeExpenseCats;
  return (
    <>
      <div className="min-w-0">
        <SegmentedControl label="Ámbito" fullWidth value={scope} onValueChange={(x) => setScope(x as typeof scope)} options={[{ value: "business", label: "Negocio (606)" }, { value: "personal", label: "Casa / personal" }]} />
        <input type="hidden" name="scope" value={scope} />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Categoría">
          <Select name="category" key={scope} defaultValue={v?.category && cats.includes(v.category) ? v.category : (cats.at(-1) ?? "Otros")}>
            {cats.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </Select>
        </Field>
        <AccountSelect name="accountId" accounts={o.accounts} scope={scope} value={v?.accountId} label="Se paga con" />
        <Field label="Proveedor">
          <Input name="supplierName" defaultValue={v?.supplierName ?? ""} />
        </Field>
        <Field label="RNC o cédula">
          <Input name="supplierRnc" defaultValue={v?.supplierRnc ?? ""} inputMode="numeric" />
        </Field>
        {scope === "business" && (
          <>
            <Field label="Tipo de gasto (606)">
              <Select name="expenseType" defaultValue={v?.expenseType ?? "02"}>
                {Object.entries(o.types).map(([k, t]) => (
                  <option key={k} value={k}>
                    {k} · {t}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Proyecto">
              <Select name="projectId" defaultValue={v?.projectId ?? ""}>
                <option value="">—</option>
                {o.projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </Select>
            </Field>
          </>
        )}
      </div>
    </>
  );
}

/** Cargar (o editar) una factura por pagar, con el archivo opcional. */
export function PayableDialog({ o, row, trigger }: { o: PayOpts; row?: PayableRow; trigger?: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState<ActionState, FormData>(savePayable, undefined);
  const [scope, setScope] = useState<"business" | "personal">(row?.scope ?? "business");
  const [file, setFile] = useState<{ id: string; name: string } | null>(row?.receiptFileId ? { id: row.receiptFileId, name: "Factura adjunta" } : null);
  useClose(state, () => setOpen(false));
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {trigger ?? (
          <Button size="sm">
            <FilePlus2 /> Cargar factura
          </Button>
        )}
      </DialogTrigger>
      <DialogContent title={row ? "Editar factura por pagar" : "Cargar factura por pagar"} description="Queda en «Por pagar» hasta que la marques pagada; entonces se registra el gasto." className="max-w-2xl">
        <form action={action} className="grid gap-3">
          {row && <input type="hidden" name="id" value={row.id} />}
          <input type="hidden" name="receiptFileId" value={file?.id ?? ""} />
          {file ? (
            <p className="flex items-center gap-2 text-xs text-muted-foreground">
              <a href={`/api/archivos/${file.id}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 underline">
                {file.name} <ExternalLink className="size-3" />
              </a>
              <Button type="button" size="sm" variant="ghost" onClick={() => setFile(null)}>
                Quitar
              </Button>
            </p>
          ) : (
            <FileDropzone
              label="Factura (opcional)"
              description="Foto o PDF de la factura"
              accept="image/*,application/pdf"
              maxFiles={1}
              dropLabel="Suelta para adjuntar"
              onUpload={async ({ file: f }, { signal, onProgress }) => {
                if (!f) throw new Error("No se pudo leer el archivo.");
                const fd = new FormData();
                fd.set("file", f);
                const res = await fetch("/api/finanzas/recibo", { method: "POST", body: fd, signal });
                const j = await res.json().catch(() => ({}));
                if (!res.ok) throw new Error(j.error || "No se pudo subir");
                onProgress(100);
                setFile({ id: j.id, name: j.name });
              }}
            />
          )}
          {!row && (
            <p className="text-xs text-muted-foreground">
              ¿Quieres que Claude lea los datos?{" "}
              <Link href="/finanzas/escanear?pendiente=1" className="inline-flex items-center gap-1 underline">
                <ScanLine className="size-3" /> Escanear la factura
              </Link>
            </p>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Descripción">
              <Input name="description" required defaultValue={row?.description ?? ""} placeholder="Factura de luz de diciembre" />
            </Field>
            <Field label="Vence el">
              <Input name="dueDate" type="date" required defaultValue={row?.dueDate ?? o.today} />
            </Field>
            <Field label="Monto total">
              <Input name="amount" type="number" step="0.01" min="0" required defaultValue={row?.amount ?? ""} />
            </Field>
            <Field label="Moneda">
              <Select name="currency" defaultValue={row?.currency ?? "DOP"}>
                <option value="DOP">RD$</option>
                <option value="USD">US$</option>
              </Select>
            </Field>
            <Field label="Fecha de la factura">
              <Input name="issueDate" type="date" defaultValue={row?.issueDate ?? ""} />
            </Field>
            {scope === "business" && (
              <>
                <Field label="NCF">
                  <Input name="ncf" defaultValue={row?.ncf ?? ""} placeholder="B0100000001" />
                </Field>
                <Field label="ITBIS">
                  <Input name="itbis" type="number" step="0.01" min="0" defaultValue={row?.itbis ?? 0} />
                </Field>
              </>
            )}
          </div>
          <ExpenseFields o={o} scope={scope} setScope={setScope} v={row} />
          <Field label="Notas">
            <Textarea name="notes" rows={2} defaultValue={row?.notes ?? ""} />
          </Field>
          {state?.error && <FormError>{state.error}</FormError>}
          <Button type="submit" loading={pending} disabled={pending}>
            {row ? "Guardar cambios" : "Guardar por pagar"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Crear o editar un gasto recurrente. */
export function RecurringDialog({ o, row, trigger }: { o: PayOpts; row?: RecurringRow; trigger?: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState<ActionState, FormData>(saveRecurring, undefined);
  const [scope, setScope] = useState<"business" | "personal">(row?.scope ?? "business");
  useClose(state, () => setOpen(false));
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {trigger ?? (
          <Button size="sm" variant="outline">
            <Repeat /> Gasto recurrente
          </Button>
        )}
      </DialogTrigger>
      <DialogContent title={row ? "Editar gasto recurrente" : "Nuevo gasto recurrente"} description="Cada vez que toca, aparece en «Por pagar» unos días antes; lo marcas pagado cuando lo pagues." className="max-w-2xl">
        <form action={action} className="grid gap-3">
          {row && <input type="hidden" name="id" value={row.id} />}
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Nombre">
              <Input name="description" required defaultValue={row?.description ?? ""} placeholder="Alquiler de la oficina" />
            </Field>
            <Field label="Monto">
              <Input name="amount" type="number" step="0.01" min="0" required defaultValue={row?.amount ?? ""} />
            </Field>
            <Field label="Moneda">
              <Select name="currency" defaultValue={row?.currency ?? "DOP"}>
                <option value="DOP">RD$</option>
                <option value="USD">US$</option>
              </Select>
            </Field>
            <Field label="Se repite">
              <Select name="frequency" defaultValue={row?.frequency ?? "monthly"}>
                <option value="weekly">Cada semana</option>
                <option value="biweekly">Cada 2 semanas</option>
                <option value="monthly">Cada mes</option>
                <option value="quarterly">Cada 3 meses</option>
                <option value="yearly">Cada año</option>
              </Select>
            </Field>
            <Field label="Primer pago" hint="Fija el día de los siguientes">
              <Input name="startDate" type="date" required defaultValue={row?.startDate ?? o.today} />
            </Field>
            <Field label="Hasta (opcional)">
              <Input name="endDate" type="date" defaultValue={row?.endDate ?? ""} />
            </Field>
            <Field label="Avisar con (días)" hint="Días antes del pago en que aparece en «Por pagar»">
              <Input name="leadDays" type="number" min={0} max={60} defaultValue={row?.leadDays ?? 5} />
            </Field>
          </div>
          <ExpenseFields o={o} scope={scope} setScope={setScope} v={row} />
          <Field label="Notas">
            <Textarea name="notes" rows={2} defaultValue={row?.notes ?? ""} />
          </Field>
          {state?.error && <FormError>{state.error}</FormError>}
          <Button type="submit" loading={pending} disabled={pending}>
            {row ? "Guardar cambios" : "Crear gasto recurrente"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Marcar pagada: fecha, monto, cuenta y forma de pago (y NCF si aún no lo tenía). */
export function PayDialog({ o, row }: { o: PayOpts; row: PayableRow }) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState<ActionState, FormData>(markPayablePaid, undefined);
  useClose(state, () => setOpen(false));
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm">
          <CheckCircle2 /> Pagada
        </Button>
      </DialogTrigger>
      <DialogContent title="Marcar como pagada" description={`${row.description} · se registra como gasto en Ingresos y gastos.`}>
        <form action={action} className="grid gap-3">
          <input type="hidden" name="id" value={row.id} />
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Fecha de pago">
              <Input name="date" type="date" required defaultValue={o.today} />
            </Field>
            <Field label={`Monto pagado (${row.currency === "USD" ? "US$" : "RD$"})`}>
              <Input name="amount" type="number" step="0.01" min="0" required defaultValue={row.amount} />
            </Field>
            <AccountSelect name="accountId" accounts={o.accounts} scope={row.scope} value={row.accountId} label="Pagado con" />
            <Field label="Forma de pago">
              <Select name="paymentMethod" defaultValue="02">
                {Object.entries(o.methods).map(([k, m]) => (
                  <option key={k} value={k}>
                    {m}
                  </option>
                ))}
              </Select>
            </Field>
            {row.currency === "USD" && (
              <Field label="Tasa (RD$ por US$)" hint={o.usdRate ? "Venta del Banco Central de hoy" : undefined}>
                <Input name="exchangeRate" type="number" step="0.0001" min="0" defaultValue={o.usdRate ?? 60} />
              </Field>
            )}
            {row.scope === "business" && !row.ncf && (
              <Field label="NCF (si ya lo tienes)" hint="Sin NCF no entra en el 606">
                <Input name="ncf" placeholder="B0100000001" />
              </Field>
            )}
          </div>
          {state?.error && <FormError>{state.error}</FormError>}
          <Button type="submit" loading={pending} disabled={pending}>
            Registrar el pago
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function useRun() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const run = (fn: () => Promise<ActionState>, ask?: string) =>
    start(async () => {
      if (ask && !window.confirm(ask)) return;
      setError("");
      const r = await fn();
      if (r?.error) setError(r.error);
      router.refresh();
    });
  return { pending, error, run };
}

export function PendingActions({ o, row }: { o: PayOpts; row: PayableRow }) {
  const { pending, error, run } = useRun();
  return (
    <div className="flex flex-wrap items-center justify-end gap-1">
      <PayDialog o={o} row={row} />
      {row.source === "bill" && (
        <PayableDialog
          o={o}
          row={row}
          trigger={
            <Button size="icon-sm" variant="ghost" aria-label={`Editar ${row.description}`}>
              <Pencil />
            </Button>
          }
        />
      )}
      {row.source === "recurring" ? (
        <Button size="icon-sm" variant="ghost" aria-label={`Saltar esta cuota de ${row.description}`} title="Saltar esta cuota" disabled={pending} onClick={() => run(() => skipPayable(row.id), `¿Saltar la cuota del ${row.dueDate}? El gasto recurrente sigue activo.`)}>
          <SkipForward />
        </Button>
      ) : (
        <Button size="icon-sm" variant="ghost" className="text-destructive" aria-label={`Borrar ${row.description}`} disabled={pending} onClick={() => run(() => deletePayable(row.id), `¿Borrar «${row.description}» de por pagar?`)}>
          <Trash2 />
        </Button>
      )}
      {error && <span className="w-full text-right text-xs text-destructive">{error}</span>}
    </div>
  );
}

export function UndoPaid({ id, label }: { id: string; label: string }) {
  const { pending, error, run } = useRun();
  return (
    <>
      <Button size="sm" variant="ghost" disabled={pending} onClick={() => run(() => markPayableUnpaid(id), "¿Dejarla pendiente otra vez? Se borra el gasto que se registró al pagarla.")}>
        <RotateCcw /> {label}
      </Button>
      {error && <span className="text-xs text-destructive">{error}</span>}
    </>
  );
}

export function RecurringActions({ o, row }: { o: PayOpts; row: RecurringRow }) {
  const { pending, error, run } = useRun();
  return (
    <div className="flex items-center justify-end gap-1">
      <RecurringDialog
        o={o}
        row={row}
        trigger={
          <Button size="icon-sm" variant="ghost" aria-label={`Editar ${row.description}`}>
            <Pencil />
          </Button>
        }
      />
      <Button size="icon-sm" variant="ghost" aria-label={row.active ? `Pausar ${row.description}` : `Reanudar ${row.description}`} title={row.active ? "Pausar" : "Reanudar"} disabled={pending} onClick={() => run(() => setRecurringActive(row.id, !row.active))}>
        {row.active ? <Pause /> : <Play />}
      </Button>
      <Button size="icon-sm" variant="ghost" className="text-destructive" aria-label={`Borrar ${row.description}`} disabled={pending} onClick={() => run(() => deleteRecurring(row.id), `¿Borrar «${row.description}»? Se quitan sus cuotas pendientes; lo ya pagado se queda.`)}>
        <Trash2 />
      </Button>
      {error && <span className="text-xs text-destructive">{error}</span>}
    </div>
  );
}

export function SourceBadge({ source }: { source: "bill" | "recurring" }) {
  return source === "recurring" ? <Badge tone="info">Recurrente</Badge> : <Badge tone="neutral">Factura</Badge>;
}
