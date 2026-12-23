"use client";
import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ExternalLink, Loader2, RotateCcw } from "lucide-react";
import { FileDropzone } from "@/components/arc/file-dropzone/file-dropzone";
import { DocumentExtract } from "@/components/arc/blocks/document-extract/document-extract";
import type { ExtractEvent, ExtractSchema, SourceDocument } from "@/components/arc/blocks/document-extract/document-extract-data";
import { scanReceipt, type ScanResult } from "@/lib/actions/receipts";
import { saveEntry } from "@/lib/actions/finance";
import { savePayable } from "@/lib/actions/payables";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/input";
import type { AccountOpt } from "./forms";
import SegmentedControl from "@/components/arc/segmented-control/segmented-control";

type Opts = { expenseCats: string[]; homeExpenseCats: string[]; types: Record<string, string>; methods: Record<string, string>; projects: { id: string; name: string }[]; accounts: AccountOpt[]; people: string[] };

const SCHEMA: ExtractSchema = {
  name: "receipt",
  title: "Gasto",
  description: "Datos de una factura o recibo para registrar el gasto",
  groups: [
    { key: "proveedor", label: "Proveedor" },
    { key: "montos", label: "Montos" },
    { key: "detalle", label: "Detalle" },
  ],
  fields: [
    { key: "supplierName", label: "Proveedor", type: "string", group: "proveedor" },
    { key: "supplierRnc", label: "RNC / cédula", type: "string", group: "proveedor" },
    { key: "ncf", label: "NCF", type: "string", group: "proveedor" },
    { key: "date", label: "Fecha", type: "date", group: "proveedor" },
    { key: "currency", label: "Moneda", type: "currency", group: "montos" },
    { key: "subtotal", label: "Subtotal", type: "money", group: "montos" },
    { key: "itbis", label: "ITBIS", type: "money", group: "montos" },
    { key: "tip", label: "Propina legal", type: "money", group: "montos" },
    { key: "total", label: "Total", type: "money", group: "montos" },
    { key: "paymentMethod", label: "Forma de pago", type: "string", group: "detalle" },
    { key: "category", label: "Categoría sugerida", type: "string", group: "detalle" },
    {
      key: "lineItems",
      label: "Artículos",
      type: "table",
      group: "detalle",
      columns: [
        { key: "description", label: "Descripción", type: "string" },
        { key: "quantity", label: "Cant.", type: "number" },
        { key: "amount", label: "Importe", type: "money" },
      ],
    },
  ],
};

const METHOD: Record<string, string> = { efectivo: "01", transferencia: "02", cheque: "02", tarjeta: "03", "tarjeta de crédito": "03", "tarjeta de débito": "03", crédito: "04" };

export function ReceiptScanner({ opts, today, pendingDefault = false }: { opts: Opts; today: string; pendingDefault?: boolean }) {
  const router = useRouter();
  const [file, setFile] = useState<{ id: string; name: string; mimeType: string } | null>(null);
  const [scan, setScan] = useState<ScanResult | null>(null);
  const [data, setData] = useState<Record<string, unknown> | null>(null);
  const [scope, setScope] = useState<"business" | "personal">("business");
  const [paid, setPaid] = useState(!pendingDefault);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();

  const doc = useMemo<SourceDocument | null>(() => {
    if (!file || !scan?.lines) return null;
    return {
      id: file.id,
      name: file.name,
      label: scan.title ?? "Documento",
      kind: "pdf",
      meta: file.mimeType === "application/pdf" ? "PDF" : "Foto",
      blocks: [{ type: "masthead", title: scan.title ?? "Documento" }, ...scan.lines.map((l) => ({ type: "paragraph" as const, text: l }))],
    };
  }, [file, scan]);

  const reset = () => {
    setFile(null);
    setScan(null);
    setData(null);
    setMsg(null);
  };

  const read = (f: { id: string; name: string; mimeType: string }) =>
    start(async () => {
      setFile(f);
      setScan(null);
      const r = await scanReceipt(f.id);
      setScan(r);
    });

  const n = (k: string) => (typeof data?.[k] === "number" ? (data[k] as number) : Number(data?.[k] ?? 0) || 0);
  const s = (k: string) => (data?.[k] == null ? "" : String(data[k]));
  const cats = scope === "business" ? opts.expenseCats : opts.homeExpenseCats;
  const suggested = cats.find((c) => c.toLowerCase() === s("category").toLowerCase()) ?? (scope === "personal" ? "Otros" : cats.at(-1));
  const total = n("total") || n("subtotal") + n("itbis") + n("tip");

  return (
    <div className="grid gap-4">
      {!file && (
        <FileDropzone
          label="Factura o recibo"
          description="Arrastra una foto o un PDF, o pulsa para elegir. En el teléfono puedes usar la cámara."
          accept="image/*,application/pdf"
          maxFiles={1}
          dropLabel="Suelta para leerlo"
          onUpload={async ({ file: f }, { signal, onProgress }) => {
            if (!f) throw new Error("No se pudo leer el archivo.");
            const fd = new FormData();
            fd.set("file", f);
            const res = await fetch("/api/finanzas/recibo", { method: "POST", body: fd, signal });
            const j = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(j.error || "No se pudo subir");
            onProgress(100);
            read({ id: j.id, name: j.name, mimeType: j.mimeType });
          }}
        />
      )}

      {file && (
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          <span className="truncate">{file.name}</span>
          <a href={`/api/archivos/${file.id}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 underline">
            Ver original <ExternalLink className="size-3" />
          </a>
          <Button size="sm" variant="ghost" className="ml-auto" onClick={reset}>
            <RotateCcw /> Otro documento
          </Button>
        </div>
      )}

      {file && !scan && (
        <p className="flex items-center justify-center gap-2 rounded-xl border border-border py-16 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" /> Claude está leyendo el documento…
        </p>
      )}
      {scan?.error && <p className="rounded-xl border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive">{scan.error}</p>}

      {doc && scan?.values && (
        <DocumentExtract
          key={doc.id}
          document={doc}
          schema={SCHEMA}
          model={{ name: "Claude (tu plan)", id: "claude", inputPrice: 0, outputPrice: 0 }}
          extract={async (): Promise<ExtractEvent[]> => scan.values!.map((v) => ({ type: "value" as const, ...v }))}
          onAccept={(d) => setData(d)}
        />
      )}

      {data && (
        <form
          className="@container grid gap-3 rounded-xl border border-border p-4"
          action={(fd) =>
            start(async () => {
              const r = paid ? await saveEntry(undefined, fd) : await savePayable(undefined, fd);
              if (r?.error) return setMsg({ ok: false, text: r.error });
              setMsg({ ok: true, text: paid ? "Gasto guardado." : "Guardada en «Por pagar»." });
              router.refresh();
              setTimeout(reset, 1200);
            })
          }
        >
          <p className="text-sm font-semibold">{paid ? "Guardar como gasto" : "Guardar como factura por pagar"}</p>
          <div className="min-w-0">
            <SegmentedControl label="¿Ya está pagada?" fullWidth value={paid ? "paid" : "pending"} onValueChange={(v) => setPaid(v === "paid")} options={[{ value: "paid", label: "Ya la pagué" }, { value: "pending", label: "Pendiente de pago" }]} />
          </div>
          <input type="hidden" name="kind" value="expense" />
          <input type="hidden" name="receiptFileId" value={file?.id ?? ""} />
          <input type="hidden" name="supplierName" value={s("supplierName")} />
          <input type="hidden" name="supplierRnc" value={s("supplierRnc").replace(/\D/g, "")} />
          <input type="hidden" name="ncf" value={scope === "business" ? s("ncf").toUpperCase() : ""} />
          <input type="hidden" name="itbis" value={scope === "business" ? String(n("itbis")) : "0"} />
          <input type="hidden" name="paymentMethod" value={METHOD[s("paymentMethod").toLowerCase()] ?? "03"} />
          <input type="hidden" name="currency" value={s("currency") === "USD" ? "USD" : "DOP"} />
          <div className="min-w-0"><SegmentedControl label="Ámbito" fullWidth value={scope} onValueChange={(v) => setScope(v as typeof scope)} options={[{ value: "business", label: "Negocio (cuenta para el 606)" }, { value: "personal", label: "Casa / personal" }]} /><input type="hidden" name="scope" value={scope} /></div>
          <div className="grid gap-3 @md:grid-cols-2 @3xl:grid-cols-4">
            <Field label="Descripción">
              <Input name="description" required defaultValue={s("supplierName") || "Gasto"} />
            </Field>
            <Field label="Fecha">
              <Input name="date" type="date" required defaultValue={s("date") || today} />
            </Field>
            {!paid && (
              <Field label="Vence el">
                <Input name="dueDate" type="date" required defaultValue={today} />
              </Field>
            )}
            <Field label="Total">
              <Input name="amount" type="number" step="0.01" min="0" required defaultValue={total ? total.toFixed(2) : ""} />
            </Field>
            {s("currency") === "USD" && (
              <Field label="Tasa">
                <Input name="exchangeRate" type="number" step="0.0001" defaultValue="60" />
              </Field>
            )}
            <Field label="Categoría">
              <Select name="category" key={scope} defaultValue={suggested}>
                {cats.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </Select>
            </Field>
            <Field label={paid ? "Pagado con" : "Se pagará con"}>
              <Select name="accountId" defaultValue="">
                <option value="">—</option>
                {opts.accounts
                  .filter((a) => a.scope === "shared" || a.scope === scope)
                  .map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                      {a.last4 ? ` ··${a.last4}` : ""}
                    </option>
                  ))}
              </Select>
            </Field>
            {scope === "business" ? (
              <>
                <Field label="Tipo de gasto (606)">
                  <Select name="expenseType" defaultValue="02">
                    {Object.entries(opts.types).map(([k, v]) => (
                      <option key={k} value={k}>
                        {k} · {v}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Proyecto">
                  <Select name="projectId" defaultValue="">
                    <option value="">—</option>
                    {opts.projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </Select>
                </Field>
              </>
            ) : (
              <Field label="¿Quién lo pagó?">
                <Input name="person" list="scan-people" placeholder="Yo" />
                <datalist id="scan-people">
                  {opts.people.map((p) => (
                    <option key={p} value={p} />
                  ))}
                </datalist>
              </Field>
            )}
          </div>
          {scope === "business" && !s("ncf") && <p className="text-[11px] text-warning">Sin NCF este gasto no entra en el 606 ni descuenta ITBIS.</p>}
          {msg && <p className={`text-xs ${msg.ok ? "text-success" : "text-destructive"}`}>{msg.text}</p>}
          <div className="flex justify-end">
            <Button type="submit" disabled={pending}>
              {pending && <Loader2 className="animate-spin" />} {paid ? "Guardar gasto" : "Guardar por pagar"}
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}
