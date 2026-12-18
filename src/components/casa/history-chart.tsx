"use client";
import { useMemo, useState } from "react";
import { STATE_ES } from "./controls";

export type Series = { entity_id: string; name: string; unit: string | null; points: { t: number; s: string }[] };
const pad = { l: 40, r: 8, t: 8, b: 20 };
const COLORS = ["#22c55e", "#38bdf8", "#f59e0b", "#a78bfa", "#f472b6", "#2dd4bf", "#fb7185", "#facc15"];
const tz = "America/Santo_Domingo";
const fmtTime = (t: number, span: number) =>
  new Intl.DateTimeFormat("es-DO", { timeZone: tz, ...(span > 2 * 86_400_000 ? { day: "numeric", month: "short" } : { hour: "numeric", minute: "2-digit" }) }).format(t);

/** Gráfico de historial: líneas para valores numéricos y franjas de color para estados (encendido/apagado…). */
export function HistoryChart({ series, from, to, height = 160 }: { series: Series[]; from: number; to: number; height?: number }) {
  const numeric = series.filter((s) => s.points.some((p) => Number.isFinite(Number(p.s)) && p.s.trim() !== ""));
  const states = series.filter((s) => !numeric.includes(s));
  return (
    <div className="grid gap-4">
      {numeric.length > 0 && <Lines series={numeric} from={from} to={to} height={height} />}
      {states.map((s, i) => (
        <Timeline key={s.entity_id} s={s} from={from} to={to} color={COLORS[(i + numeric.length) % COLORS.length]} />
      ))}
      {!series.length && <p className="py-6 text-center text-xs text-muted-foreground">Sin historial en este periodo.</p>}
    </div>
  );
}

function Lines({ series, from, to, height }: { series: Series[]; from: number; to: number; height: number }) {
  const W = 600;
  const H = height;
  const [hover, setHover] = useState<number | null>(null);
  const { lo, hi, lines } = useMemo(() => {
    const vals = series.flatMap((s) => s.points.map((p) => Number(p.s)).filter(Number.isFinite));
    let lo = Math.min(...vals);
    let hi = Math.max(...vals);
    if (lo === hi) {
      lo -= 1;
      hi += 1;
    }
    const x = (t: number) => pad.l + ((t - from) / (to - from)) * (W - pad.l - pad.r);
    const y = (v: number) => pad.t + (1 - (v - lo) / (hi - lo)) * (H - pad.t - pad.b);
    const lines = series.map((s) => {
      const pts = s.points.filter((p) => Number.isFinite(Number(p.s)));
      // Escalonado: el valor se mantiene hasta el siguiente cambio.
      let d = "";
      pts.forEach((p, i) => {
        const px = x(Math.max(from, p.t));
        const py = y(Number(p.s));
        d += i === 0 ? `M${px},${py}` : `H${px}V${py}`;
      });
      if (pts.length) d += `H${x(to)}`;
      return { d, last: pts.at(-1) };
    });
    return { lo, hi, lines };
  }, [series, from, to, H]);
  const ticks = [lo, (lo + hi) / 2, hi];
  const unit = series[0]?.unit ?? "";
  const valueAt = (s: Series, t: number) => {
    let v: string | null = null;
    for (const p of s.points) if (p.t <= t) v = p.s;
    return v;
  };
  return (
    <div className="grid gap-2">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full touch-none select-none"
        role="img"
        aria-label={`Historial de ${series.map((s) => s.name).join(", ")}`}
        onPointerMove={(e) => {
          const r = (e.currentTarget as SVGElement).getBoundingClientRect();
          const fx = ((e.clientX - r.left) / r.width) * W;
          setHover(from + ((fx - pad.l) / (W - pad.l - pad.r)) * (to - from));
        }}
        onPointerLeave={() => setHover(null)}
      >
        {ticks.map((v, i) => {
          const y = pad.t + (1 - (v - lo) / (hi - lo)) * (H - pad.t - pad.b);
          return (
            <g key={i}>
              <line x1={pad.l} x2={W - pad.r} y1={y} y2={y} stroke="currentColor" strokeOpacity={0.08} />
              <text x={pad.l - 6} y={y + 3} textAnchor="end" className="fill-muted-foreground text-[10px] tabular-nums">
                {Number(v.toFixed(1))}
              </text>
            </g>
          );
        })}
        {[from, (from + to) / 2, to].map((t, i) => (
          <text key={i} x={pad.l + (i / 2) * (W - pad.l - pad.r)} y={H - 4} textAnchor={i === 0 ? "start" : i === 2 ? "end" : "middle"} className="fill-muted-foreground text-[10px]">
            {fmtTime(t, to - from)}
          </text>
        ))}
        {lines.map((l, i) => (
          <path key={i} d={l.d} fill="none" stroke={COLORS[i % COLORS.length]} strokeWidth={1.75} vectorEffect="non-scaling-stroke" />
        ))}
        {hover != null && hover >= from && hover <= to && <line x1={pad.l + ((hover - from) / (to - from)) * (W - pad.l - pad.r)} x2={pad.l + ((hover - from) / (to - from)) * (W - pad.l - pad.r)} y1={pad.t} y2={H - pad.b} stroke="currentColor" strokeOpacity={0.3} />}
      </svg>
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
        {series.map((s, i) => (
          <span key={s.entity_id} className="flex items-center gap-1.5">
            <span className="size-2 rounded-full" style={{ background: COLORS[i % COLORS.length] }} />
            {s.name}
            <b className="font-medium text-foreground tabular-nums">
              {hover != null ? (valueAt(s, hover) ?? "–") : (s.points.at(-1)?.s ?? "–")}
              {s.unit ?? unit ? ` ${s.unit ?? unit}` : ""}
            </b>
          </span>
        ))}
        {hover != null && <span className="ml-auto">{fmtTime(hover, 0)}</span>}
      </div>
    </div>
  );
}

function Timeline({ s, from, to, color }: { s: Series; from: number; to: number; color: string }) {
  const segs = s.points.map((p, i) => ({ s: p.s, a: Math.max(from, p.t), b: s.points[i + 1]?.t ?? to })).filter((x) => x.b > x.a);
  const active = new Set(["on", "open", "playing", "home", "unlocked", "heat", "cool", "auto", "active", "cleaning", "detected"]);
  return (
    <div className="grid gap-1">
      <p className="text-[11px] text-muted-foreground">{s.name}</p>
      <div className="relative flex h-6 overflow-hidden rounded-md bg-muted">
        {segs.map((g, i) => (
          <div
            key={i}
            title={`${STATE_ES[g.s] ?? g.s} · ${fmtTime(g.a, 0)} → ${fmtTime(g.b, 0)}`}
            className="h-full border-r border-background/40 text-[10px] leading-6 text-white/90"
            style={{ width: `${((g.b - g.a) / (to - from)) * 100}%`, background: g.s === "unavailable" || g.s === "unknown" ? "transparent" : active.has(g.s) ? color : `${color}40` }}
          >
            <span className="block truncate px-1">{(g.b - g.a) / (to - from) > 0.08 ? (STATE_ES[g.s] ?? g.s) : ""}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
