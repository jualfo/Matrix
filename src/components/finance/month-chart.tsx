import type { MonthPoint } from "@/lib/finance/data";

const MONTHS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const short = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${Math.round(n / 1e3)}k` : `${Math.round(n)}`);

/** Barras agrupadas ingresos/gastos por mes (SVG, sin dependencias). */
export function MonthChart({ data }: { data: MonthPoint[] }) {
  const W = 720;
  const H = 220;
  const pad = { l: 40, r: 8, t: 10, b: 24 };
  const max = Math.max(1, ...data.flatMap((d) => [d.income, d.expense]));
  const nice = Math.pow(10, Math.floor(Math.log10(max)));
  const top = Math.ceil(max / nice) * nice;
  const iw = W - pad.l - pad.r;
  const ih = H - pad.t - pad.b;
  const slot = iw / data.length;
  const bw = Math.min(16, slot / 3);
  const y = (v: number) => pad.t + ih - (v / top) * ih;
  return (
    <figure className="grid gap-2">
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label="Ingresos y gastos por mes">
        {[0, 0.5, 1].map((f) => (
          <g key={f}>
            <line x1={pad.l} x2={W - pad.r} y1={y(top * f)} y2={y(top * f)} stroke="currentColor" className="text-border" strokeDasharray={f ? "2 4" : undefined} />
            <text x={pad.l - 6} y={y(top * f) + 3} textAnchor="end" className="fill-muted-foreground text-[10px]">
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
              <text x={cx} y={H - 8} textAnchor="middle" className="fill-muted-foreground text-[10px]">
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
  );
}
