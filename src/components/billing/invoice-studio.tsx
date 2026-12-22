"use client";
import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { GripVertical, Loader2, Plus, Trash2 } from "lucide-react";
import { fxRateFor, saveInvoice, issueInvoice, type InvoicePayload } from "@/lib/actions/billing";
import { computeTotals, formatMoney, type LineInput } from "@/lib/billing/money";
import { ECF_LABELS, MODIFICATION_CODES, SALES_ECF_TYPES } from "@/lib/billing/ecf-xml";
import { Card, CardContent } from "@/components/ui/card";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";

type ClientOpt = { id: string; name: string; rnc: string | null; currency: "DOP" | "USD"; withholds: boolean; kind: string };
type RefOpt = { id: string; label: string };

export type StudioInitial = Omit<InvoicePayload, "lines"> & { lines: LineInput[] };

export function InvoiceStudio({
  initial,
  clients,
  projects,
  references,
  retain,
  ecfReady,
  fx: initialFx = null,
}: {
  initial: StudioInitial;
  clients: ClientOpt[];
  projects: { id: string; name: string }[];
  references: RefOpt[];
  retain: { itbisPct: number; isrPct: number };
  ecfReady: boolean;
  /** Tasa del Banco Central ya puesta en la factura (día y venta), o null. */
  fx?: { day: string; sell: number } | null;
}) {
  const router = useRouter();
  const [f, setF] = useState<StudioInitial>(initial);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const set = <K extends keyof StudioInitial>(k: K, v: StudioInitial[K]) => setF((x) => ({ ...x, [k]: v }));
  const [fx, setFx] = useState(initialFx);
  const [fxBusy, setFxBusy] = useState(false);
  /** Pone la tasa del Banco Central del día de la factura (venta), salvo que se haya escrito a mano. */
  const loadRate = (currency: "DOP" | "USD", day: string, force = false) => {
    if (currency !== "USD" || (f.exchangeRateManual && !force) || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return;
    setFxBusy(true);
    void fxRateFor(day)
      .then((r) => {
        if ("error" in r) {
          setFx(null);
          setError(r.error);
          return;
        }
        setFx({ day: r.day, sell: r.sell });
        setF((x) => ({ ...x, exchangeRate: r.sell, exchangeRateManual: false }));
      })
      .finally(() => setFxBusy(false));
  };
  const shortDay = (d: string) => d.split("-").reverse().join("/");
  const setLine = (i: number, patch: Partial<LineInput>) => setF((x) => ({ ...x, lines: x.lines.map((l, j) => (j === i ? { ...l, ...patch } : l)) }));
  const client = clients.find((c) => c.id === f.clientId);
  const isQuote = f.kind === "quote";
  const totals = useMemo(
    () =>
      computeTotals(
        f.lines.map((l) => ({ ...l, quantity: Number(l.quantity) || 0, unitPrice: Number(l.unitPrice) || 0, discount: Number(l.discount) || 0 })),
        { withholds: !!client?.withholds && !isQuote, itbisPct: retain.itbisPct, isrPct: retain.isrPct },
      ),
    [f.lines, client, isQuote, retain],
  );
  const money = (n: number) => formatMoney(n, f.currency);
  const isNote = f.ecfType === "33" || f.ecfType === "34";

  const submit = (emit: boolean) =>
    start(async () => {
      setError(null);
      const r = await saveInvoice(f);
      if (r.error || !r.id) return setError(r.error ?? "No se pudo guardar");
      if (emit) {
        const e = await issueInvoice(r.id);
        if (e.error) {
          router.push(`/facturacion/${r.id}?error=${encodeURIComponent(e.error)}`);
          return;
        }
      }
      router.push(`/facturacion/${r.id}`);
      router.refresh();
    });

  return (
    <div className="grid gap-4 xl:grid-cols-[1fr_22rem]">
      <div className="grid content-start gap-4">
        <Card>
          <CardContent className="grid gap-4 pt-5">
            <div className="flex flex-wrap items-center gap-2">
              {(["invoice", "quote"] as const).map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => set("kind", k)}
                  className={cn("rounded-md border px-3 py-1.5 text-xs", f.kind === k ? "border-foreground font-medium" : "border-border text-muted-foreground")}
                >
                  {k === "invoice" ? "Factura" : "Cotización"}
                </button>
              ))}
              {!isQuote && (
                <Select value={f.ecfType ?? ""} onChange={(e) => set("ecfType", (e.target.value || null) as StudioInitial["ecfType"])} className="ml-auto w-auto">
                  {SALES_ECF_TYPES.map((t) => (
                    <option key={t} value={t}>
                      E{t} · {ECF_LABELS[t]}
                    </option>
                  ))}
                  <option value="">Sin e-CF (factura interna)</option>
                </Select>
              )}
            </div>
            {!isQuote && f.ecfType && !ecfReady && (
              <p className="rounded-md border border-warning/30 bg-warning/10 px-3 py-2 text-xs text-warning">
                Para emitir e-CF falta configurar el emisor, el certificado o las secuencias en <Link href="/facturacion/ecf" className="underline">e-CF y DGII</Link>. Puedes guardar el borrador.
              </p>
            )}
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Cliente">
                <div className="flex gap-2">
                  <Select
                    value={f.clientId}
                    onChange={(e) => {
                      const c = clients.find((x) => x.id === e.target.value);
                      setF((x) => ({ ...x, clientId: e.target.value, currency: c?.currency ?? x.currency }));
                      if (c?.currency === "USD" && f.currency !== "USD") loadRate("USD", f.issueDate);
                    }}
                  >
                    <option value="" disabled>
                      Elige…
                    </option>
                    {clients.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                        {c.rnc ? ` · ${c.rnc}` : ""}
                      </option>
                    ))}
                  </Select>
                  <Button asChild variant="outline" size="icon" aria-label="Nuevo cliente">
                    <Link href="/facturacion/clientes/nuevo">
                      <Plus />
                    </Link>
                  </Button>
                </div>
                {client?.withholds && !isQuote && <p className="text-[11px] text-muted-foreground">Agente de retención: se calculan ITBIS ({retain.itbisPct}%) e ISR ({retain.isrPct}%) retenidos.</p>}
                {client && !client.rnc && f.ecfType && f.ecfType !== "32" && <p className="text-[11px] text-destructive">Este cliente no tiene RNC/cédula; hace falta para E{f.ecfType}.</p>}
              </Field>
              <Field label="Proyecto">
                <Select value={f.projectId ?? ""} onChange={(e) => set("projectId", e.target.value || null)}>
                  <option value="">Ninguno</option>
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
            <div className="grid gap-4 sm:grid-cols-4">
              <Field label="Fecha">
                <Input
                  type="date"
                  value={f.issueDate}
                  onChange={(e) => {
                    set("issueDate", e.target.value);
                    loadRate(f.currency, e.target.value);
                  }}
                />
              </Field>
              <Field label={isQuote ? "Válida hasta" : "Vence"}>
                <Input type="date" value={f.dueDate ?? ""} onChange={(e) => set("dueDate", e.target.value || null)} />
              </Field>
              <Field label="Moneda">
                <Select
                  value={f.currency}
                  onChange={(e) => {
                    const cur = e.target.value as "DOP" | "USD";
                    set("currency", cur);
                    loadRate(cur, f.issueDate);
                  }}
                >
                  <option value="DOP">RD$ (DOP)</option>
                  <option value="USD">US$ (USD)</option>
                </Select>
              </Field>
              {f.currency === "USD" && (
                <Field label="Tasa (RD$ por US$)">
                  <Input
                    type="number"
                    step="0.0001"
                    value={f.exchangeRate == null ? "" : String(f.exchangeRate)}
                    onChange={(e) => setF((x) => ({ ...x, exchangeRate: Number(e.target.value), exchangeRateManual: true }))}
                  />
                  <span className="text-[11px] text-muted-foreground">
                    {fxBusy ? (
                      "Buscando la tasa del Banco Central…"
                    ) : f.exchangeRateManual ? (
                      <>
                        Escrita a mano.{" "}
                        <button type="button" className="underline" onClick={() => loadRate("USD", f.issueDate, true)}>
                          Usar la del Banco Central
                        </button>
                      </>
                    ) : fx ? (
                      `Banco Central, venta del ${shortDay(fx.day)}. Queda fija al emitir.`
                    ) : (
                      "Se pone la del Banco Central al guardar."
                    )}
                  </span>
                </Field>
              )}
            </div>
            {isNote && (
              <div className="grid gap-4 rounded-lg border border-border p-3 sm:grid-cols-3">
                <Field label="Factura que modifica">
                  <Select value={f.referenceId ?? ""} onChange={(e) => set("referenceId", e.target.value || null)}>
                    <option value="">Elige…</option>
                    {references.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.label}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Motivo (código DGII)">
                  <Select value={f.modificationCode ?? "3"} onChange={(e) => set("modificationCode", e.target.value)}>
                    {Object.entries(MODIFICATION_CODES).map(([k, v]) => (
                      <option key={k} value={k}>
                        {k} · {v}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Explicación">
                  <Input value={f.modificationReason ?? ""} maxLength={90} onChange={(e) => set("modificationReason", e.target.value)} />
                </Field>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardContent className="@container grid gap-2 pt-5">
            <div className="hidden grid-cols-[1rem_1fr_6rem_4.5rem_7rem_6rem_6rem_7rem_2rem] gap-2 px-1 text-[11px] text-muted-foreground @4xl:grid">
              <span />
              <span>Descripción</span>
              <span>Tipo</span>
              <span className="text-right">Cant.</span>
              <span className="text-right">Precio</span>
              <span className="text-right">Desc.</span>
              <span>ITBIS</span>
              <span className="text-right">Importe</span>
              <span />
            </div>
            {f.lines.map((l, i) => (
              <div key={i} className="grid grid-cols-2 gap-2 rounded-lg border border-border p-2 @4xl:grid-cols-[1rem_1fr_6rem_4.5rem_7rem_6rem_6rem_7rem_2rem] @4xl:items-center @4xl:border-0 @4xl:p-0">
                <GripVertical className="hidden size-4 text-muted-foreground @4xl:block" />
                <Input className="col-span-2 @4xl:col-span-1" value={l.description} placeholder="Desarrollo web — diciembre" onChange={(e) => setLine(i, { description: e.target.value })} />
                <Cell label="Tipo">
                  <Select value={l.kind} onChange={(e) => setLine(i, { kind: e.target.value as LineInput["kind"] })}>
                    <option value="service">Servicio</option>
                    <option value="good">Bien</option>
                  </Select>
                </Cell>
                <Cell label="Cantidad">
                  <Input type="number" step="0.01" min="0" inputMode="decimal" className="text-right tabular-nums" value={l.quantity} onChange={(e) => setLine(i, { quantity: e.target.value as unknown as number })} />
                </Cell>
                <Cell label="Precio unitario">
                  <Input type="number" step="0.01" min="0" inputMode="decimal" className="text-right tabular-nums" value={l.unitPrice} onChange={(e) => setLine(i, { unitPrice: e.target.value as unknown as number })} />
                </Cell>
                <Cell label="Descuento">
                  <Input type="number" step="0.01" min="0" inputMode="decimal" className="text-right tabular-nums" value={l.discount} onChange={(e) => setLine(i, { discount: e.target.value as unknown as number })} />
                </Cell>
                <Cell label="ITBIS" className="col-span-2 @4xl:col-span-1">
                  <Select value={l.itbisRate} onChange={(e) => setLine(i, { itbisRate: Number(e.target.value) })}>
                    <option value={18}>18%</option>
                    <option value={16}>16%</option>
                    <option value={0}>Exento</option>
                  </Select>
                </Cell>
                <div className="col-span-2 flex items-center gap-2 border-t border-border pt-2 @4xl:contents">
                  <span className="text-[11px] text-muted-foreground @4xl:hidden">Importe</span>
                  <span className="ml-auto text-right text-[13px] font-semibold tabular-nums whitespace-nowrap @4xl:ml-0 @4xl:font-normal">{money(totals.perLine[i]?.amount ?? 0)}</span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label="Quitar línea"
                    disabled={f.lines.length === 1}
                    onClick={() => setF((x) => ({ ...x, lines: x.lines.filter((_, j) => j !== i) }))}
                  >
                    <Trash2 />
                  </Button>
                </div>
              </div>
            ))}
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="w-fit"
              onClick={() => setF((x) => ({ ...x, lines: [...x.lines, { description: "", kind: "service", quantity: 1, unitPrice: 0, discount: 0, itbisRate: 18 }] }))}
            >
              <Plus /> Línea
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="grid gap-4 pt-5 sm:grid-cols-3">
            <Field label="Notas para el cliente">
              <Textarea rows={3} value={f.notes ?? ""} onChange={(e) => set("notes", e.target.value)} />
            </Field>
            <Field label="Términos">
              <Textarea rows={3} value={f.terms ?? ""} onChange={(e) => set("terms", e.target.value)} />
            </Field>
            <Field label="Datos de pago">
              <Textarea rows={3} value={f.paymentInfo ?? ""} onChange={(e) => set("paymentInfo", e.target.value)} placeholder="Banco, cuenta, titular…" />
            </Field>
          </CardContent>
        </Card>
      </div>

      <div className="grid content-start gap-4 xl:sticky xl:top-4">
        <Card>
          <CardContent className="@container grid gap-2 pt-5 text-[13px]">
            <Row label="Subtotal" value={money(totals.subtotal)} />
            {totals.discountTotal > 0 && <Row label="Descuentos" value={`-${money(totals.discountTotal)}`} />}
            {totals.gravado18 > 0 && <Row label="ITBIS 18%" value={money(totals.itbis18)} />}
            {totals.gravado16 > 0 && <Row label="ITBIS 16%" value={money(totals.itbis16)} />}
            {totals.exento > 0 && <Row label="Exento" value={money(totals.exento)} />}
            <Row label="Total" value={money(totals.total)} strong />
            {(totals.itbisWithheld > 0 || totals.isrWithheld > 0) && (
              <>
                {totals.itbisWithheld > 0 && <Row label="ITBIS retenido" value={`-${money(totals.itbisWithheld)}`} />}
                {totals.isrWithheld > 0 && <Row label="ISR retenido" value={`-${money(totals.isrWithheld)}`} />}
                <Row label="Recibirás" value={money(totals.netToReceive)} strong />
              </>
            )}
            {f.currency === "USD" && f.exchangeRate ? (
              <p className="text-[11px] text-muted-foreground">
                Equivale a {formatMoney(Math.round(totals.total * Number(f.exchangeRate) * 100) / 100, "DOP")} · tasa RD${Number(f.exchangeRate).toFixed(4)}
                {!f.exchangeRateManual && fx ? ` del ${shortDay(fx.day)}` : ""}
              </p>
            ) : null}
          </CardContent>
        </Card>
        {!isQuote && (
          <Card>
            <CardContent className="flex flex-wrap items-center justify-between gap-3 pt-5">
              <div>
                <p className="text-[13px] font-medium">Recordatorios de pago</p>
                <p className="text-[11px] text-muted-foreground">Correo al cliente si se vence sin pagar.</p>
              </div>
              <Switch aria-label="Recordatorios de factura" checked={f.reminders} onCheckedChange={(v) => set("reminders", v)} />
            </CardContent>
          </Card>
        )}
        {error && <p className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">{error}</p>}
        <div className="grid gap-2">
          <Button variant="outline" disabled={pending} onClick={() => submit(false)}>
            {pending && <Loader2 className="animate-spin" />} Guardar borrador
          </Button>
          {!isQuote && (
            <Button disabled={pending || (!!f.ecfType && !ecfReady)} onClick={() => submit(true)}>
              {pending && <Loader2 className="animate-spin" />}
              {f.ecfType ? "Guardar, firmar y enviar a la DGII" : "Guardar y emitir"}
            </Button>
          )}
          {f.ecfType && !isQuote && <p className="text-[11px] text-muted-foreground">Al emitir se asigna el e-NCF y ya no se puede editar: las correcciones se hacen con nota de crédito.</p>}
        </div>
      </div>
    </div>
  );
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={cn("flex justify-between", strong ? "border-t border-border pt-2 text-base font-semibold" : "text-muted-foreground")}>
      <span>{label}</span>
      <span className="tabular-nums text-foreground">{value}</span>
    </div>
  );
}

/** En pantallas estrechas cada campo de la línea lleva su etiqueta; en ancho, la cabecera de la tabla la da. */
function Cell({ label, className, children }: { label: string; className?: string; children: React.ReactNode }) {
  return (
    <label className={`grid min-w-0 gap-1 ${className ?? ""}`}>
      <span className="text-[11px] text-muted-foreground @4xl:hidden">{label}</span>
      {children}
    </label>
  );
}
