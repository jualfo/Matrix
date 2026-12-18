"use client";
import { useMemo, useState } from "react";

type P = { t: number; c: number; h: number; l: number };

/** Gráfico de área con cursor: precio y hora bajo el puntero. */
export function PriceChart({ points, up, range, currency }: { points: P[]; up: boolean; range: string; currency: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const W = 800;
  const H = 260;
  const PAD = { l: 8, r: 56, t: 12, b: 22 };
  const geo = useMemo(() => {
    if (points.length < 2) return null;
    const lo = Math.min(...points.map((p) => p.c));
    const hi = Math.max(...points.map((p) => p.c));
    const span = hi - lo || hi * 0.01 || 1;
    const x = (i: number) => PAD.l + (i / (points.length - 1)) * (W - PAD.l - PAD.r);
    const y = (v: number) => PAD.t + (1 - (v - lo + span * 0.08) / (span * 1.16)) * (H - PAD.t - PAD.b);
    const line = points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(p.c).toFixed(1)}`).join(" ");
    const area = `${line} L${x(points.length - 1).toFixed(1)} ${H - PAD.b} L${PAD.l} ${H - PAD.b} Z`;
    const ticks = [hi, lo + span / 2, lo].map((v) => ({ v, y: y(v) }));
    return { x, y, line, area, ticks };
  }, [points, PAD.b, PAD.l, PAD.r, PAD.t]);
  if (!geo) return <div className="grid h-64 place-items-center text-sm text-muted-foreground">Sin datos para este periodo.</div>;
  const color = up ? "var(--success)" : "var(--destructive)";
  const fmtT = (t: number) =>
    new Date(t).toLocaleString("es-DO", range === "1d" || range === "5d" ? { timeZone: "America/Santo_Domingo", weekday: range === "5d" ? "short" : undefined, hour: "numeric", minute: "2-digit" } : { timeZone: "America/Santo_Domingo", day: "numeric", month: "short", year: range === "1y" ? "2-digit" : undefined });
  const fmtP = (v: number) => v.toLocaleString("en-US", { maximumFractionDigits: v < 10 ? 4 : 2, minimumFractionDigits: 2 });
  const h = hover != null ? points[hover] : null;
  return (
    <div className="relative">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="h-auto w-full touch-none select-none"
        onPointerMove={(e) => {
          const r = (e.currentTarget as SVGSVGElement).getBoundingClientRect();
          const px = ((e.clientX - r.left) / r.width) * W;
          const i = Math.round(((px - PAD.l) / (W - PAD.l - PAD.r)) * (points.length - 1));
          setHover(Math.max(0, Math.min(points.length - 1, i)));
        }}
        onPointerLeave={() => setHover(null)}
        role="img"
        aria-label="Gráfico de precio"
      >
        <defs>
          <linearGradient id="mx-area" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity="0.28" />
            <stop offset="100%" stopColor={color} stopOpacity="0" />
          </linearGradient>
        </defs>
        {geo.ticks.map((t) => (
          <g key={t.v}>
            <line x1={PAD.l} x2={W - PAD.r} y1={t.y} y2={t.y} stroke="currentColor" className="text-border" strokeDasharray="2 4" />
            <text x={W - PAD.r + 6} y={t.y + 3} className="fill-muted-foreground text-[11px] tabular-nums">
              {fmtP(t.v)}
            </text>
          </g>
        ))}
        <path d={geo.area} fill="url(#mx-area)" />
        <path d={geo.line} fill="none" stroke={color} strokeWidth={1.75} strokeLinejoin="round" />
        <text x={PAD.l} y={H - 6} className="fill-muted-foreground text-[11px]">
          {fmtT(points[0].t)}
        </text>
        <text x={W - PAD.r} y={H - 6} textAnchor="end" className="fill-muted-foreground text-[11px]">
          {fmtT(points[points.length - 1].t)}
        </text>
        {h && hover != null && (
          <g>
            <line x1={geo.x(hover)} x2={geo.x(hover)} y1={PAD.t} y2={H - PAD.b} stroke="currentColor" className="text-muted-foreground" strokeWidth={0.75} />
            <circle cx={geo.x(hover)} cy={geo.y(h.c)} r={3.5} fill={color} />
          </g>
        )}
      </svg>
      {h && (
        <div className="pointer-events-none absolute left-2 top-1 rounded-md bg-popover/90 px-2 py-1 text-xs tabular-nums shadow">
          <b>
            {fmtP(h.c)} {currency}
          </b>{" "}
          · {fmtT(h.t)}
        </div>
      )}
    </div>
  );
}
