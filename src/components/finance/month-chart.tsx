"use client";
import { useState } from "react";
import { Sparkline } from "@/components/arc/sparkline/sparkline";
import type { MonthPoint } from "@/lib/finance/data";

const MONTHS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const short = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${Math.round(n / 1e3)}k` : `${Math.round(n)}`);

/** Barras agrupadas ingresos/gastos por mes (SVG, sin dependencias). */
export function MonthChart({ data: series }: { data: MonthPoint[] }) {
  const [months, setMonths] = useState(12);
  const data = series.slice(-months);
  const [order, setOrder] = useState<"month" | "income" | "expense">("month");
  const [descending, setDescending] = useState(true);
  const money = (n: number) => n.toLocaleString("es-DO", { style: "currency", currency: "DOP" });
  const rows = [...data].sort((a, b) => (descending ? -1 : 1) *
    (order === "month" ? a.month.localeCompare(b.month) : a[order] - b[order]));
  const W = 720;
  const H = 220;
  const pad = { l: 76, r: 8, t: 18, b: 36 };
  const max = Math.max(1, ...data.flatMap((d) => [d.income, d.expense]));
  const nice = Math.pow(10, Math.floor(Math.log10(max)));
  const top = Math.ceil(max / nice) * nice;
  const iw = W - pad.l - pad.r;
  const ih = H - pad.t - pad.b;
  const slot = iw / Math.max(1, data.length);
  const bw = Math.min(16, slot / 3);
  const y = (v: number) => pad.t + ih - (v / top) * ih;
  return (
    <div className="grid min-w-0 gap-4">
      <div role="group" aria-label="Periodo" className="flex flex-wrap gap-1">
        {[3,6,12].map(n => <button type="button" key={n} aria-pressed={n === months} onClick={() => setMonths(n)} className="rounded-lg border px-2 py-2 text-xs aria-pressed:bg-primary aria-pressed:text-primary-foreground">{n} meses</button>)}
      </div>
      <figure className="@container grid min-w-0 gap-2">
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label="Ingresos y gastos por mes">
        {[0, 0.5, 1].map((f) => (
          <g key={f}>
            <line x1={pad.l} x2={W - pad.r} y1={y(top * f)} y2={y(top * f)} stroke="currentColor" className="text-border" strokeDasharray={f ? "2 4" : undefined} />
            <text x={pad.l - 6} y={y(top * f) + 3} textAnchor="end" className="fill-muted-foreground text-[21px] @md:text-[15px]">
              {short(top * f)}
            </text>
          </g>
        ))}
        {data.map((d, i) => {
          const cx = pad.l + slot * i + slot / 2;
          return (
            <g key={d.month}>
              <rect x={cx - bw - 1} y={y(d.income)} width={bw} height={Math.max(0, pad.t + ih - y(d.income))} rx={2} className="fill-success">
                <title>{`Ingresos ${d.month}: RD$ ${d.income.toLocaleString("es-DO")}`}</title>
              </rect>
              <rect x={cx + 1} y={y(d.expense)} width={bw} height={Math.max(0, pad.t + ih - y(d.expense))} rx={2} className="fill-destructive/80">
                <title>{`Gastos ${d.month}: RD$ ${d.expense.toLocaleString("es-DO")}`}</title>
              </rect>
              <text x={cx} y={H - 9} textAnchor="middle" className="fill-muted-foreground text-[21px] @md:text-[15px]">
                {MONTHS[Number(d.month.slice(5)) - 1]}
              </text>
            </g>
          );
        })}
      </svg>
      <figcaption className="flex gap-4 text-xs text-muted-foreground">
        <span className="flex items-center gap-1.5">
          <span className="size-2 rounded-sm bg-success" /> Ingresos
        </span>
        <span className="flex items-center gap-1.5">
          <span className="size-2 rounded-sm bg-destructive/80" /> Gastos
        </span>
      </figcaption>
    </figure>
      {data.length > 1 && <Sparkline label="Balance mensual" labels={data.map(d => d.month)}
        data={data.map(d => d.income - d.expense)} formatValue={money} tone="success" />}
      <details>
        <summary className="cursor-pointer text-sm font-medium">Importes por mes</summary>
        <div className="overflow-x-auto">
          <table className="mt-2 w-full whitespace-nowrap text-right text-xs tabular-nums">
            <thead><tr>{(["month", "income", "expense"] as const).map((key, i) => (
              <th key={key} aria-sort={order === key ? descending ? "descending" : "ascending" : "none"}>
                <button type="button" className="p-2" onClick={() => {
                  setDescending(key === order ? !descending : true);
                  setOrder(key);
                }}>{["Mes", "Ingresos", "Gastos"][i]} {order === key ? descending ? "↓" : "↑" : "↕"}</button>
              </th>
            ))}<th className="p-2">Balance</th></tr></thead>
            <tbody>{rows.map(d => <tr key={d.month} className="border-t hover:bg-muted">
              <th scope="row" className="p-2">{d.month}</th>
              <td className="p-2">{money(d.income)}</td><td className="p-2">{money(d.expense)}</td>
              <td className="p-2">{money(d.income - d.expense)}</td>
            </tr>)}</tbody>
          </table>
        </div>
      </details>
    </div>
  );
}
