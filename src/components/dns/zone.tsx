"use client";
import { FormError } from "@/components/ui/form-error";
import { DeleteForm } from "@/components/ui/confirm-delete";
import { useActionState, useEffect, useState } from "react";
import { History, Pencil, Plus, Trash2 } from "lucide-react";
import { deleteDnsRecord, restoreDnsBackup, saveDnsRecord, type DnsState } from "@/lib/actions/dns";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

type Rec = { type: string; name: string; data: string; ttl: number; priority?: number; key: string; editable: boolean };
type Hist = { at: string; by: string; action: string; count: number };

const TYPES = ["A", "AAAA", "CNAME", "MX", "TXT", "SRV", "CAA"];
const TONE: Record<string, "info" | "success" | "warning" | "neutral" | "danger"> = { A: "info", AAAA: "info", CNAME: "success", MX: "warning", TXT: "neutral", NS: "neutral", SOA: "neutral" };
const HINT: Record<string, string> = { A: "179.66.151.124", AAAA: "2001:db8::1", CNAME: "destino.com", MX: "mx.servidor.com", TXT: "v=spf1 include:… ~all", SRV: "destino.com", CAA: '0 issue "letsencrypt.org"' };
const ttlLabel = (s: number) => (s >= 86400 ? `${s / 86400} d` : s >= 3600 ? `${s / 3600} h` : `${s / 60} min`);

function RecordForm({ domainId, rec, onDone, defaultName }: { domainId: string; rec?: Rec; onDone?: () => void; defaultName?: string }) {
  const [state, action] = useActionState<DnsState, FormData>(saveDnsRecord, undefined);
  const [type, setType] = useState(rec?.type ?? "A");
  useEffect(() => {
    if (state?.ok) onDone?.();
  }, [state, onDone]);
  return (
    <form action={action} className="grid gap-2">
      <input type="hidden" name="domainId" value={domainId} />
      {rec && <input type="hidden" name="original" value={rec.key} />}
      <div className="grid gap-2 grid-cols-[repeat(auto-fit,minmax(min(100%,9rem),1fr))]">
        <Select name="type" value={type} onChange={(e) => setType(e.target.value)} aria-label="Tipo">
          {TYPES.map((t) => (
            <option key={t}>{t}</option>
          ))}
        </Select>
        <Input name="name" defaultValue={rec?.name ?? defaultName ?? ""} placeholder="@ o www" aria-label="Nombre" className="font-mono" />
        <Input name="data" defaultValue={rec?.data ?? ""} placeholder={HINT[type]} aria-label="Valor" required className="font-mono" />
        <Select name="ttl" defaultValue={String(rec?.ttl ?? 3600)} aria-label="TTL">
          {[600, 1800, 3600, 14400, 43200, 86400].map((t) => (
            <option key={t} value={t}>
              {ttlLabel(t)}
            </option>
          ))}
        </Select>
        {type === "MX" || type === "SRV" ? <Input name="priority" type="number" min={0} defaultValue={rec?.priority ?? 10} aria-label="Prioridad" placeholder="Prior." /> : <span />}
        <div className="flex gap-1">
          <SubmitButton size="sm">{rec ? "Guardar" : "Añadir"}</SubmitButton>
          {onDone && rec && (
            <Button type="button" size="sm" variant="ghost" onClick={onDone}>
              Cancelar
            </Button>
          )}
        </div>
      </div>
      <FormError>{state?.error}</FormError>
      {state?.info && !rec && <p className="text-xs text-success">{state.info}</p>}
    </form>
  );
}

function DeleteButton({ domainId, rec }: { domainId: string; rec: Rec }) {
  const [state, action] = useActionState<DnsState, FormData>(deleteDnsRecord, undefined);
  const [armed, setArmed] = useState(false);
  if (!armed)
    return (
      <Button size="sm" variant="ghost" className="h-7 px-2 text-muted-foreground hover:text-destructive" onClick={() => setArmed(true)} aria-label="Borrar registro">
        <Trash2 className="size-3.5" />
      </Button>
    );
  return (
    <DeleteForm title="Eliminar registro DNS" action={action} className="flex items-center gap-1">
      <input type="hidden" name="domainId" value={domainId} />
      <input type="hidden" name="key" value={rec.key} />
      <SubmitButton size="sm" variant="destructive" className="h-7 px-2 text-xs">
        Borrar
      </SubmitButton>
      <Button type="button" size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={() => setArmed(false)}>
        No
      </Button>
      {state?.error && <span className="text-xs text-destructive">{state.error}</span>}
    </DeleteForm>
  );
}

function RestoreButton({ domainId, index }: { domainId: string; index: number }) {
  const [state, action] = useActionState<DnsState, FormData>(restoreDnsBackup, undefined);
  const [armed, setArmed] = useState(false);
  return armed ? (
    <form action={action} className="flex items-center gap-1">
      <input type="hidden" name="domainId" value={domainId} />
      <input type="hidden" name="index" value={index} />
      <SubmitButton size="sm" variant="outline" className="h-7 px-2 text-xs">
        Sí, restaurar
      </SubmitButton>
      <Button type="button" size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={() => setArmed(false)}>
        No
      </Button>
      {state?.error && <span className="text-xs text-destructive">{state.error}</span>}
    </form>
  ) : (
    <Button size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={() => setArmed(true)}>
      Restaurar
    </Button>
  );
}

export function DnsZone({ domainId, domain, records, history, defaultName }: { domainId: string; domain: string; records: Rec[]; history: Hist[]; defaultName?: string }) {
  const [editing, setEditing] = useState<string | null>(null);
  const [filter, setFilter] = useState("");
  const shown = filter ? records.filter((r) => r.type === filter) : records;
  const types = [...new Set(records.map((r) => r.type))];
  return (
    <div className="grid gap-4">
      <Card>
        <CardHeader className="flex-wrap">
          <div className="min-w-[14rem] flex-1">
            <CardTitle>Zona DNS en GoDaddy</CardTitle>
            <CardDescription>
              {records.length} registros de {domain}. Antes de cada cambio Matrix guarda una copia de la zona.
            </CardDescription>
          </div>
          <div className="flex shrink-0 flex-wrap gap-1 text-xs">
            {["", ...types].map((t) => (
              <button key={t || "all"} type="button" onClick={() => setFilter(t)} className={`rounded-md px-2 py-1 ${filter === t ? "bg-accent font-medium" : "text-muted-foreground hover:bg-accent/50"}`}>
                {t || "Todos"}
              </button>
            ))}
          </div>
        </CardHeader>
        <CardContent className="grid gap-3">
          <div className="rounded-lg border border-dashed border-border p-3">
            <p className="mb-2 flex items-center gap-1.5 text-xs font-medium">
              <Plus className="size-3.5" /> Nuevo registro
            </p>
            <RecordForm domainId={domainId} defaultName={defaultName} />
          </div>
          <div className="divide-y divide-border rounded-lg border border-border">
            {shown.map((r) =>
              editing === r.key ? (
                <div key={r.key} className="bg-accent/30 p-3">
                  <RecordForm domainId={domainId} rec={r} onDone={() => setEditing(null)} />
                </div>
              ) : (
                <div key={r.key} className="grid grid-cols-[4rem_minmax(0,1fr)_auto] items-center gap-3 px-3 py-2 text-[13px] xl:grid-cols-[4.5rem_10rem_minmax(0,1fr)_4rem_auto]">
                  <Badge tone={TONE[r.type] ?? "neutral"} className="w-fit font-mono">
                    {r.type}
                  </Badge>
                  <span className="wrap-anywhere font-mono text-xs">{r.name}</span>
                  <span className="col-span-2 min-w-0 break-all font-mono text-xs text-muted-foreground xl:col-span-1">
                    {r.priority != null && (r.type === "MX" || r.type === "SRV") ? <span className="mr-1.5 text-foreground">{r.priority}</span> : null}
                    {r.data}
                  </span>
                  <span className="hidden text-xs text-muted-foreground xl:inline">{ttlLabel(r.ttl)}</span>
                  {r.editable ? (
                    <div className="flex items-center justify-end gap-0.5">
                      <Button size="sm" variant="ghost" className="h-7 px-2 text-muted-foreground" onClick={() => setEditing(r.key)} aria-label="Editar registro">
                        <Pencil className="size-3.5" />
                      </Button>
                      <DeleteButton domainId={domainId} rec={r} />
                    </div>
                  ) : (
                    <span className="text-right text-[11px] text-muted-foreground">GoDaddy</span>
                  )}
                </div>
              ),
            )}
          </div>
        </CardContent>
      </Card>
      {history.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <History className="size-4" /> Copias de la zona
            </CardTitle>
          </CardHeader>
          <CardContent className="divide-y divide-border">
            {history.map((h, i) => (
              <div key={h.at + i} className="flex flex-wrap items-center gap-3 py-2 text-[13px]">
                <span className="w-40 text-xs text-muted-foreground">{new Date(h.at).toLocaleString("es-DO", { timeZone: "America/Santo_Domingo", dateStyle: "short", timeStyle: "short" })}</span>
                <span className="flex-1">
                  Antes de: {h.action} <span className="text-xs text-muted-foreground">· {h.by} · {h.count} registros</span>
                </span>
                <RestoreButton domainId={domainId} index={i} />
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
