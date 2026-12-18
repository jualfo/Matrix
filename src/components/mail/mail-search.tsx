"use client";
import { useState } from "react";
import Link from "next/link";
import { PenSquare, Search, SlidersHorizontal } from "lucide-react";
import type { MailFilters } from "@/lib/mail/search";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function MailSearch({ composing, cuenta, q, filters = {} }: { composing?: boolean; cuenta?: string; q?: string; filters?: MailFilters }) {
  const [expanded, setExpanded] = useState(false);
  return <form action="/correo" className="min-w-0 px-3 pt-3 md:px-4">
    {cuenta && <input type="hidden" name="cuenta" value={cuenta} />}
    <div className="flex items-center gap-1 rounded-xl bg-muted/60 p-1">
      <Button type="submit" size="icon" variant="ghost" aria-label="Buscar"><Search /></Button>
      <input name="q" aria-label="Buscar correo" defaultValue={q} placeholder="Buscar correo" className="h-9 min-w-0 flex-1 bg-transparent text-base outline-none md:text-sm" />
      <Button type="button" variant={Object.values(filters).some(Boolean) ? "default" : "ghost"} size="icon" aria-expanded={expanded} aria-label="Búsqueda avanzada" onClick={() => setExpanded(!expanded)}><SlidersHorizontal /></Button>
      {!composing && <Link href="/correo/redactar" aria-label="Redactar" className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary text-primary-foreground md:hidden"><PenSquare className="size-4" /></Link>}
    </div>
    <div hidden={!expanded}>
      <div className="mt-2 grid min-w-0 grid-cols-[repeat(auto-fit,minmax(min(100%,10rem),1fr))] gap-2 rounded-xl border p-3 text-xs">
        {([["de","De"],["para","Para"],["asunto","Asunto"],["desde","Desde"],["hasta","Hasta"]] as const).map(([key,label]) =>
          <label key={key} className="grid min-w-0 gap-1">{label}
            <Input className="min-w-0" type={key === "desde" || key === "hasta" ? "date" : "text"} name={key} defaultValue={filters[key]} />
          </label>)}
        <div className="col-span-full flex flex-wrap items-center gap-3">
          <label className="mr-auto flex items-center gap-2"><input type="checkbox" name="noleidos" value="1" defaultChecked={filters.noleidos === "1"} />Sin leer</label>
          <a className="underline" href={cuenta ? "/correo?cuenta=" + encodeURIComponent(cuenta) : "/correo"}>Limpiar</a>
          <Button type="submit" size="sm">Aplicar filtros</Button>
        </div>
      </div>
    </div>
  </form>;
}
