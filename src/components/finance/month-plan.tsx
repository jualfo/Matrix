"use client";
import { useState, useTransition } from "react";
import { monthPlan } from "@/lib/month-plan";
import { saveBudget } from "@/lib/actions/budget";
import { Input } from "../ui/input";
import { Button } from "../ui/button";

const money = (amount: number) => amount.toLocaleString("es-DO", { style:"currency", currency:"DOP" });
export function MonthPlan({ date, spent, budget }: { date: string; spent: number; budget: number }) {
  const [limit, setLimit] = useState(String(budget || ""));
  const [status, setStatus] = useState("");
  const [pending, start] = useTransition();
  const amount = Number(limit);
  const plan = monthPlan(date, spent, amount);
  return <section className="grid min-w-0 gap-3 rounded-xl border bg-card p-4">
    <h2 className="text-sm font-semibold">Presupuesto personal de gastos · {date.slice(0,7)}</h2>
    <form className="flex flex-wrap items-end gap-2" onSubmit={e => {
      e.preventDefault();
      start(async () => {
        try { await saveBudget(date.slice(0,7), amount); setStatus(amount ? "Presupuesto guardado" : "Límite retirado"); }
        catch { setStatus("No se pudo guardar el presupuesto."); }
      });
    }}>
      <label className="grid min-w-0 flex-1 basis-44 gap-1 text-xs text-muted-foreground">Límite mensual (RD$)
        <Input type="number" min="0" max="999999999999" step=".01" placeholder="Sin límite" disabled={pending} value={limit} onChange={e => { setLimit(e.target.value); setStatus(""); }} />
      </label>
      <Button disabled={pending}>{pending ? "Guardando…" : "Guardar"}</Button>
      <span role="status" className="text-xs">{status}</span>
    </form>
    {amount > 0 && <div className="grid gap-1 text-sm">
      <progress aria-label="Gastos del mes" className="h-2 w-full accent-brand" value={Math.max(0, Math.min(spent, amount))} max={amount}/>
      <p className={plan.remaining < 0 ? "text-destructive" : ""}>{plan.remaining < 0 ? "Exceso" : "Disponible"} · {money(Math.abs(plan.remaining))}</p>
    </div>}
    <p className="text-xs text-muted-foreground">Proyección al cierre · {money(plan.estimate)} si se mantiene el gasto diario medio de los primeros {plan.day} días.</p>
  </section>;
}
