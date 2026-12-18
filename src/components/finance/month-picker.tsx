import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";

const NAMES = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];
export const monthLabel = (ym: string) => `${NAMES[Number(ym.slice(5)) - 1]} ${ym.slice(0, 4)}`;
export function shiftMonth(ym: string, n: number) {
  const [y, m] = ym.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7);
}

export function MonthPicker({ ym, base, extra = "" }: { ym: string; base: string; extra?: string }) {
  return (
    <div className="flex items-center gap-1">
      <Link href={`${base}?mes=${shiftMonth(ym, -1)}${extra}`} className="rounded-md p-1.5 hover:bg-accent" aria-label="Mes anterior">
        <ChevronLeft className="size-4" />
      </Link>
      <span className="w-36 text-center text-sm font-medium">{monthLabel(ym)}</span>
      <Link href={`${base}?mes=${shiftMonth(ym, 1)}${extra}`} className="rounded-md p-1.5 hover:bg-accent" aria-label="Mes siguiente">
        <ChevronRight className="size-4" />
      </Link>
    </div>
  );
}
