"use client";
import { Sparkline } from "@/components/arc/sparkline/sparkline";

export function Latency({ data, labels }: { data: number[]; labels: string[] }) {
  if (data.length < 2) return null;
  const sorted = [...data].sort((a,b) => a-b);
  return <div className="min-w-0 rounded-xl border p-3">
    <Sparkline data={data} labels={labels} label="Latencia" width={560} height={88} formatValue={ms => Math.round(ms) + " ms"} />
    <p className="mt-2 text-xs text-muted-foreground">P95 · {sorted[Math.ceil(data.length * .95)-1]} ms · {data.length} respuestas correctas</p>
  </div>;
}
