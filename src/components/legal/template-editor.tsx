"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Copy, Save } from "lucide-react";
import type { LegalField } from "@/db/schema";
import { duplicateLegalTemplate, saveLegalTemplate } from "@/lib/actions/legal";
import { fillTemplate, placeholders } from "@/lib/legal/template";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, Input, Textarea } from "@/components/ui/input";
import { FormError } from "@/components/ui/form-error";
import { ContractPreview } from "./preview";

const SOURCES = "hoy, proveedor.nombre, proveedor.documento, proveedor.direccion, proveedor.correo, proveedor.telefono, cliente.nombre, cliente.documento, cliente.rnc, cliente.direccion, cliente.correo, cliente.telefono, cliente.representante, cliente.moneda, proyecto.nombre, proyecto.dominio, proyecto.descripcion";

/** Editor de plantillas: texto con {{campos}}, cuestionario en JSON y vista previa con valores de ejemplo. */
export function TemplateEditor({ initial }: { initial?: { id: string; name: string; description: string | null; body: string; fields: LegalField[]; active: boolean } }) {
  const router = useRouter();
  const [name, setName] = useState(initial?.name ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [body, setBody] = useState(initial?.body ?? "# Título del contrato\n\nEn Santo Domingo, a los {{fecha_contrato}}.\n\n## Primero: Objeto\n\n…");
  const [fields, setFields] = useState(JSON.stringify(initial?.fields ?? [{ key: "fecha_contrato", label: "Fecha del contrato", type: "date", step: "Partes", required: true, source: "hoy" }], null, 2));
  const [active, setActive] = useState(initial?.active ?? true);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const parsed = useMemo(() => {
    try {
      return JSON.parse(fields) as LegalField[];
    } catch {
      return null;
    }
  }, [fields]);
  // Vista previa: cada campo muestra su etiqueta entre corchetes, o su valor por defecto.
  const sample = useMemo(() => {
    const ctx: Record<string, string> = {};
    for (const k of placeholders(body)) ctx[k] = `[${k}]`;
    for (const f of parsed ?? []) ctx[f.key] = f.default || `[${f.label}]`;
    return fillTemplate(body, ctx);
  }, [body, parsed]);

  const save = () =>
    start(async () => {
      setError(null);
      setNote(null);
      const r = await saveLegalTemplate({ id: initial?.id, name, description, body, fields, active });
      if (r?.error) return setError(r.error);
      setNote("Plantilla guardada.");
      if (!initial?.id && r?.id) router.replace(`/legal/plantillas/${r.id}`);
      else router.refresh();
    });

  return (
    <div className="grid gap-[var(--space-4)] lg:grid-cols-2">
      <Card>
        <CardContent className="grid gap-[var(--space-3)] p-[var(--space-4)]">
          <Field label="Nombre">
            <Input value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          <Field label="Descripción">
            <Input value={description} onChange={(e) => setDescription(e.target.value)} />
          </Field>
          <Field label="Texto del contrato" hint="# título · ## cláusula · - viñeta · **negrita** · {{campo}} · {{#si campo}}…{{/si}} para partes opcionales.">
            <Textarea rows={18} className="font-mono text-xs" value={body} onChange={(e) => setBody(e.target.value)} />
          </Field>
          <Field label="Cuestionario (JSON)" hint={`Cada pregunta: key, label, type (text, textarea, number, money, date, select, email), step, required, help, options, default, source. Fuentes: ${SOURCES}.`}>
            <Textarea rows={12} className="font-mono text-xs" value={fields} onChange={(e) => setFields(e.target.value)} />
          </Field>
          {!parsed && <FormError>El cuestionario no es un JSON válido.</FormError>}
          <Checkbox checked={active} onChange={(e) => setActive(e.target.checked)}>
            Disponible para crear documentos
          </Checkbox>
          {error && <FormError>{error}</FormError>}
          {note && <p className="text-sm text-[var(--text-secondary)]">{note}</p>}
          <div className="flex flex-wrap gap-2">
            <Button loading={pending} disabled={!parsed} onClick={save}>
              <Save className="size-4" /> Guardar plantilla
            </Button>
            {initial?.id && (
              <Button
                variant="outline"
                disabled={pending}
                onClick={() =>
                  start(async () => {
                    const r = await duplicateLegalTemplate(initial.id);
                    if (r?.id) router.push(`/legal/plantillas/${r.id}`);
                    else if (r?.error) setError(r.error);
                  })
                }
              >
                <Copy className="size-4" /> Duplicar
              </Button>
            )}
          </div>
        </CardContent>
      </Card>
      <div className="lg:sticky lg:top-4 lg:self-start">
        <ContractPreview body={sample} />
      </div>
    </div>
  );
}
