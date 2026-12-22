"use client";
import { useActionState, useState } from "react";
import { saveAccount } from "@/lib/actions/finance";
import type { ActionState } from "@/lib/actions/result";
import { Field, Input, Select } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit";
import { FormError } from "@/components/ui/form-error";

const COLORS = ["#1e293b", "#1d4ed8", "#0f766e", "#7c3aed", "#b91c1c", "#c2410c", "#15803d", "#0e7490"];

export function AccountForm() {
  const [state, action] = useActionState<ActionState, FormData>(saveAccount, undefined);
  const [kind, setKind] = useState("bank");
  const [round, setRound] = useState(0);
  const [color, setColor] = useState(COLORS[1]);
  return (
    <form
      key={round}
      action={async (fd) => {
        await action(fd);
        setRound((r) => r + 1);
      }}
      className="@container grid gap-3"
    >
      <Field label="Nombre">
        <Input name="name" required placeholder="Cuenta de ahorros Popular" />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Tipo">
          <Select name="kind" value={kind} onChange={(e) => setKind(e.target.value)}>
            <option value="bank">Cuenta bancaria</option>
            <option value="credit">Tarjeta de crédito</option>
            <option value="debit">Tarjeta de débito</option>
            <option value="cash">Efectivo</option>
            <option value="wallet">Billetera digital</option>
          </Select>
        </Field>
        <Field label="Banco o emisor">
          <Input name="institution" placeholder="Banco Popular" />
        </Field>
        <Field label="Últimos 4 dígitos">
          <Input name="last4" inputMode="numeric" maxLength={4} placeholder="1234" autoComplete="off" />
        </Field>
        <Field label="Moneda">
          <Select name="currency" defaultValue="DOP">
            <option>DOP</option>
            <option>USD</option>
          </Select>
        </Field>
        <Field label="Se usa para">
          <Select name="scope" defaultValue="shared">
            <option value="shared">Negocio y casa</option>
            <option value="personal">Casa</option>
            <option value="business">Negocio</option>
          </Select>
        </Field>
        <Field label="Titular">
          <Input name="owner" placeholder="Yo" />
        </Field>
        <Field label={kind === "credit" ? "Deuda actual" : "Saldo actual"}>
          <Input name="openingBalance" type="number" step="0.01" defaultValue="0" />
        </Field>
        {kind === "credit" && (
          <Field label="Límite">
            <Input name="creditLimit" type="number" step="0.01" />
          </Field>
        )}
        {kind === "credit" && (
          <>
            <Field label="Día de corte">
              <Input name="closingDay" type="number" min={1} max={31} />
            </Field>
            <Field label="Día de pago">
              <Input name="dueDay" type="number" min={1} max={31} />
            </Field>
          </>
        )}
      </div>
      <label className="flex items-start gap-2 text-xs">
        <input type="checkbox" name="tracksMoney" value="1" defaultChecked className="mt-0.5 size-4 accent-[var(--brand)]" />
        <span>
          La uso para registrar gastos e ingresos
          <span className="block text-muted-foreground">Desmárcala para guardar la tarjeta solo como referencia: no sale en gastos, saldos ni reportes.</span>
        </span>
      </label>
      <div className="grid gap-1.5">
        <span className="text-xs text-muted-foreground">Color de la tarjeta</span>
        <input type="hidden" name="color" value={color} />
        <div className="flex flex-wrap gap-2">
          {COLORS.map((c) => (
            <button key={c} type="button" onClick={() => setColor(c)} className={`size-7 rounded-full border-2 ${color === c ? "border-foreground" : "border-transparent"}`} style={{ background: c }} aria-label={`Color ${c}`} aria-pressed={color === c} />
          ))}
        </div>
      </div>
      <FormError>{state?.error}</FormError>
      {state?.ok && <p className="text-xs text-success">Cuenta guardada.</p>}
      <div className="flex justify-end">
        <SubmitButton>Guardar</SubmitButton>
      </div>
    </form>
  );
}
