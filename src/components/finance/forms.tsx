"use client";
import { useActionState, useState } from "react";
import { saveEntry, saveGoal } from "@/lib/actions/finance";
import type { ActionState } from "@/lib/actions/result";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { RncLookup } from "@/components/billing/rnc-lookup";
import { SubmitButton } from "@/components/ui/submit";

type Opts = { incomeCats: string[]; expenseCats: string[]; types: Record<string, string>; methods: Record<string, string>; projects: { id: string; name: string }[]; today: string };

export function EntryForm({ kind: initialKind, ...o }: Opts & { kind: "income" | "expense" }) {
  const [state, action] = useActionState<ActionState, FormData>(saveEntry, undefined);
  const [kind, setKind] = useState(initialKind);
  const [currency, setCurrency] = useState("DOP");
  const [round, setRound] = useState(0);
  const [supplier, setSupplier] = useState({ name: "", rnc: "" });
  return (
    <form
      key={round}
      action={async (fd) => {
        await action(fd);
        setRound((r) => r + 1);
        setSupplier({ name: "", rnc: "" });
      }}
      className="@container grid gap-3"
    >
      <div className="flex gap-1 rounded-lg bg-muted p-1 text-xs">
        {(["expense", "income"] as const).map((k) => (
          <label key={k} className={`flex-1 cursor-pointer rounded-md px-3 py-1.5 text-center ${kind === k ? "bg-background font-medium shadow-sm" : "text-muted-foreground"}`}>
            <input type="radio" name="kind" value={k} checked={kind === k} onChange={() => setKind(k)} className="sr-only" />
            {k === "expense" ? "Gasto" : "Ingreso"}
          </label>
        ))}
      </div>
      <div className="grid gap-3 @md:grid-cols-2 @3xl:grid-cols-[9rem_1fr_12rem]">
        <Field label="Fecha">
          <Input name="date" type="date" defaultValue={o.today} required />
        </Field>
        <Field label="Descripción" className="@md:col-span-2 @3xl:col-span-1">
          <Input name="description" required placeholder={kind === "expense" ? "Renovación VPS Hostinger" : "Venta de plantilla"} />
        </Field>
        <Field label="Categoría">
          <Select name="category">
            {(kind === "expense" ? o.expenseCats : o.incomeCats).map((c) => (
              <option key={c}>{c}</option>
            ))}
          </Select>
        </Field>
      </div>
      <div className="grid grid-cols-2 gap-3 @3xl:grid-cols-4">
        <Field label="Monto total">
          <Input name="amount" type="number" step="0.01" min="0" required />
        </Field>
        <Field label="Moneda">
          <Select name="currency" value={currency} onChange={(e) => setCurrency(e.target.value)}>
            <option>DOP</option>
            <option>USD</option>
          </Select>
        </Field>
        {currency === "USD" && (
          <Field label="Tasa">
            <Input name="exchangeRate" type="number" step="0.0001" defaultValue="60" />
          </Field>
        )}
        <Field label="Proyecto">
          <Select name="projectId" defaultValue="">
            <option value="">—</option>
            {o.projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      {kind === "expense" && (
        <details className="rounded-lg border border-border p-3">
          <summary className="cursor-pointer text-xs font-medium">Comprobante fiscal (para el 606 y el ITBIS adelantado)</summary>
          <RncLookup className="mt-3" onPick={(h) => setSupplier({ name: h.name, rnc: h.rnc })} />
          <div className="mt-3 grid gap-3 @md:grid-cols-2 @3xl:grid-cols-3">
            <Field label="Proveedor">
              <Input name="supplierName" value={supplier.name} onChange={(e) => setSupplier((x) => ({ ...x, name: e.target.value }))} />
            </Field>
            <Field label="RNC / cédula">
              <Input name="supplierRnc" inputMode="numeric" value={supplier.rnc} onChange={(e) => setSupplier((x) => ({ ...x, rnc: e.target.value }))} />
            </Field>
            <Field label="NCF">
              <Input name="ncf" placeholder="B0100000001" className="uppercase" />
            </Field>
            <Field label="ITBIS incluido">
              <Input name="itbis" type="number" step="0.01" min="0" defaultValue="0" />
            </Field>
            <Field label="Tipo de gasto (606)">
              <Select name="expenseType" defaultValue="02">
                {Object.entries(o.types).map(([k, v]) => (
                  <option key={k} value={k}>
                    {k} · {v}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Forma de pago">
              <Select name="paymentMethod" defaultValue="03">
                {Object.entries(o.methods).map(([k, v]) => (
                  <option key={k} value={k}>
                    {k} · {v}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
        </details>
      )}
      <Field label="Notas">
        <Textarea name="notes" rows={2} />
      </Field>
      {state?.error && <p className="text-xs text-destructive">{state.error}</p>}
      <div className="flex justify-end">
        <SubmitButton>Guardar</SubmitButton>
      </div>
    </form>
  );
}

export function GoalForm() {
  const [state, action] = useActionState<ActionState, FormData>(saveGoal, undefined);
  const [metric, setMetric] = useState("income_month");
  return (
    <form action={action} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_14rem_9rem_9rem_9rem_auto] lg:items-end">
      <Field label="Meta">
        <Input name="name" required placeholder="Ingresos de diciembre" />
      </Field>
      <Field label="Se mide con">
        <Select name="metric" value={metric} onChange={(e) => setMetric(e.target.value)}>
          <option value="income_month">Ingresos del mes</option>
          <option value="income_year">Ingresos del año</option>
          <option value="billing_month">Facturado en el mes</option>
          <option value="custom">Manual</option>
        </Select>
      </Field>
      <Field label="Objetivo (RD$)">
        <Input name="target" type="number" step="0.01" required />
      </Field>
      {metric === "custom" ? (
        <Field label="Llevas">
          <Input name="current" type="number" step="0.01" defaultValue="0" />
        </Field>
      ) : (
        <span />
      )}
      <Field label="Fecha límite">
        <Input name="dueDate" type="date" />
      </Field>
      <SubmitButton>Añadir</SubmitButton>
      {state?.error && <p className="text-xs text-destructive sm:col-span-2 lg:col-span-6">{state.error}</p>}
    </form>
  );
}
