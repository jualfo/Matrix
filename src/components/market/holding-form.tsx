"use client";
import { FormError } from "@/components/ui/form-error";
import { useActionState, useState } from "react";
import { saveHolding, type MarketState } from "@/lib/actions/market";
import { Field, Input, Select } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit";

type H = { id: string; symbol: string; kind: string; name: string | null; quantity: number; avgCost: number; currency: string; account: string | null };

export function HoldingForm({ h }: { h?: H }) {
  const [round, setRound] = useState(0);
  const [state, action] = useActionState<MarketState, FormData>(async (p, f) => {
    const r = await saveHolding(p, f);
    if (r?.ok && !h) setRound((n) => n + 1);
    return r;
  }, undefined);
  return (
    <form action={action} className="grid gap-3 grid-cols-[repeat(auto-fit,minmax(min(100%,11rem),1fr))] sm:items-end" key={round}>
      {h && <input type="hidden" name="id" value={h.id} />}
      <Field label="Símbolo">
        <Input name="symbol" defaultValue={h?.symbol} required placeholder="AAPL, BTC" />
      </Field>
      <Field label="Tipo">
        <Select name="kind" defaultValue={h?.kind ?? "stock"}>
          <option value="stock">Acción</option>
          <option value="etf">ETF</option>
          <option value="crypto">Cripto</option>
          <option value="forex">Divisa</option>
          <option value="future">Futuro</option>
        </Select>
      </Field>
      <Field label="Nombre">
        <Input name="name" defaultValue={h?.name ?? ""} />
      </Field>
      <Field label="Cantidad">
        <Input name="quantity" type="number" step="any" defaultValue={h?.quantity} required />
      </Field>
      <Field label="Costo medio">
        <Input name="avgCost" type="number" step="any" defaultValue={h?.avgCost} required />
      </Field>
      <Field label="Moneda">
        <Select name="currency" defaultValue={h?.currency ?? "USD"}>
          <option>USD</option>
          <option>DOP</option>
        </Select>
      </Field>
      <Field label="Cuenta">
        <Input name="account" defaultValue={h?.account ?? ""} placeholder="Bróker o wallet" />
      </Field>
      <SubmitButton size="sm">{h ? "Guardar" : "Añadir"}</SubmitButton>
      <FormError>{state?.error}</FormError>
    </form>
  );
}
