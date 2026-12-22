"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { ArrowLeft, ArrowRight, Check, FileText } from "lucide-react";
import type { LegalField } from "@/db/schema";
import { saveLegalDocument } from "@/lib/actions/legal";
import { baseContext, prefill, type ClientInfo, type ProjectInfo, type ProviderInfo } from "@/lib/legal/context";
import { fillTemplate, missingFields, stepsOf } from "@/lib/legal/template";
import { motionTokensV2 as motionTokens } from "@/components/arc/lib/motion-tokens";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { FormError } from "@/components/ui/form-error";
import { ContractPreview } from "./preview";

export type WizardTemplate = { id: string; name: string; description: string | null; body: string; fields: LegalField[] };
export type WizardClient = ClientInfo & { id: string };
export type WizardProject = ProjectInfo & { id: string; clientId: string | null };

type Props = {
  templates: WizardTemplate[];
  clients: WizardClient[];
  projects: WizardProject[];
  provider: ProviderInfo;
  today: string;
  initial?: { id?: string; templateId?: string; clientId?: string | null; projectId?: string | null; title?: string; data?: Record<string, string> };
};

/** Asistente paso a paso: plantilla → cliente y proyecto → cuestionario por pasos → revisión. */
export function LegalWizard({ templates, clients, projects, provider, today, initial }: Props) {
  const router = useRouter();
  const reduce = useReducedMotion();
  const [templateId, setTemplateId] = useState(initial?.templateId ?? "");
  const [clientId, setClientId] = useState(initial?.clientId ?? "");
  const [projectId, setProjectId] = useState(initial?.projectId ?? "");
  const [title, setTitle] = useState(initial?.title ?? "");
  const [data, setData] = useState<Record<string, string>>(initial?.data ?? {});
  const [touched, setTouched] = useState<Set<string>>(new Set(Object.keys(initial?.data ?? {})));
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  // Con plantilla ya elegida (desde «Usar» o al editar) se empieza en el cliente.
  const [step, setStep] = useState(initial?.templateId ? 1 : 0);

  const template = templates.find((t) => t.id === templateId);
  const client = clients.find((c) => c.id === clientId) ?? null;
  const project = projects.find((p) => p.id === projectId) ?? null;
  const ctx = useMemo(() => baseContext(provider, client, project, today), [provider, client, project, today]);
  // Lo que el usuario no ha tocado se llena solo con el cliente, el proyecto y los valores por defecto.
  const values = useMemo(() => {
    if (!template) return {};
    const auto = prefill(template.fields, ctx);
    return Object.fromEntries(template.fields.map((f) => [f.key, touched.has(f.key) ? (data[f.key] ?? "") : (auto[f.key] ?? "")]));
  }, [template, ctx, data, touched]);

  const qSteps = template ? stepsOf(template.fields) : [];
  const steps = ["Plantilla", "Cliente y proyecto", ...qSteps, "Revisión"];
  const last = steps.length - 1;
  const body = template ? fillTemplate(template.body, { ...ctx, ...values }, template.fields) : "";
  const autoTitle = template ? `${template.name.replace(/ \(DEMO\)$/, "")}${client ? ` · ${client.name}` : ""}` : "";

  const set = (key: string, v: string) => {
    setData((d) => ({ ...d, [key]: v }));
    setTouched((t) => new Set(t).add(key));
  };
  const stepFields = step >= 2 && step < last ? template!.fields.filter((f) => f.step === qSteps[step - 2]) : [];
  const stepMissing = missingFields(stepFields, values);
  const canNext = step === 0 ? !!template : step === 1 ? true : step < last ? stepMissing.length === 0 : true;

  const save = () => {
    setError(null);
    const missing = template ? missingFields(template.fields, values) : [];
    if (missing.length) return setError(`Faltan datos: ${missing.join(", ")}.`);
    start(async () => {
      const res = await saveLegalDocument({ id: initial?.id, templateId, clientId: clientId || null, projectId: projectId || null, title: title.trim() || autoTitle, data: values });
      if (res?.error) setError(res.error);
      else if (res?.id) router.push(`/legal/${res.id}`);
    });
  };

  const input = (f: LegalField) => {
    const v = values[f.key] ?? "";
    if (f.type === "textarea") return <Textarea rows={5} value={v} onChange={(e) => set(f.key, e.target.value)} />;
    if (f.type === "select")
      return (
        <Select value={v} onChange={(e) => set(f.key, e.target.value)}>
          <option value="">Elige…</option>
          {(f.options ?? []).map((o) => (
            <option key={o} value={o}>
              {o}
            </option>
          ))}
        </Select>
      );
    const type = f.type === "money" || f.type === "number" ? "number" : f.type === "date" ? "date" : f.type === "email" ? "email" : "text";
    return <Input type={type} step={f.type === "money" ? "0.01" : undefined} inputMode={f.type === "money" ? "decimal" : undefined} value={v} onChange={(e) => set(f.key, e.target.value)} />;
  };

  return (
    <div className="grid gap-[var(--space-4)] lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <div className="grid content-start gap-[var(--space-4)]">
        <ol className="flex flex-wrap gap-1.5" aria-label="Pasos">
          {steps.map((s, i) => (
            <li key={s}>
              <Button
                size="sm"
                variant={i === step ? "default" : "ghost"}
                disabled={i > step && (!template || i > 1)}
                onClick={() => i <= step && setStep(i)}
                aria-current={i === step ? "step" : undefined}
              >
                {i < step ? <Check className="size-3.5" /> : <span className="tabular-nums">{i + 1}</span>} {s}
              </Button>
            </li>
          ))}
        </ol>

        <Card>
          <CardContent className="p-[var(--space-5)]">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={step}
                initial={reduce ? false : { opacity: 0, x: 12 }}
                animate={{ opacity: 1, x: 0, transition: { duration: motionTokens.duration.standard, ease: [...motionTokens.ease.enter] } }}
                exit={reduce ? { opacity: 0 } : { opacity: 0, x: -12, transition: { duration: motionTokens.duration.fast } }}
                className="grid gap-[var(--space-4)]"
              >
                {step === 0 && (
                  <div className="grid gap-2">
                    <h2 className="text-base font-semibold">¿Qué documento vas a crear?</h2>
                    {templates.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setTemplateId(t.id)}
                        aria-pressed={t.id === templateId}
                        className="flex items-start gap-3 rounded-[var(--radius-control)] border border-border p-3 text-left hover:bg-[var(--surface-muted)] aria-pressed:border-[var(--accent)] aria-pressed:bg-[var(--surface-muted)]"
                      >
                        <FileText className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                        <span>
                          <span className="block font-medium">{t.name}</span>
                          {t.description && <span className="block text-sm text-muted-foreground">{t.description}</span>}
                        </span>
                      </button>
                    ))}
                  </div>
                )}

                {step === 1 && (
                  <>
                    <h2 className="text-base font-semibold">¿Para quién es?</h2>
                    <Field label="Cliente" hint="Sus datos (nombre, RNC, dirección, correo) entran solos en el contrato.">
                      <Select
                        value={clientId}
                        onChange={(e) => {
                          setClientId(e.target.value);
                          const own = projects.filter((p) => p.clientId === e.target.value);
                          if (own.length === 1 && !projectId) setProjectId(own[0].id);
                        }}
                      >
                        <option value="">Sin cliente (llenar a mano)</option>
                        {clients.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                      </Select>
                    </Field>
                    <Field label="Proyecto" hint="El contrato aparecerá en la sección Legal del proyecto.">
                      <Select
                        value={projectId}
                        onChange={(e) => {
                          setProjectId(e.target.value);
                          const p = projects.find((x) => x.id === e.target.value);
                          if (p?.clientId && !clientId) setClientId(p.clientId);
                        }}
                      >
                        <option value="">Sin proyecto</option>
                        {projects.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                          </option>
                        ))}
                      </Select>
                    </Field>
                    {client && (!client.email || !client.address || !client.rnc) && (
                      <p className="text-sm text-[var(--text-secondary)]">
                        A este cliente le falta {[!client.rnc && "RNC o cédula", !client.address && "dirección", !client.email && "correo"].filter(Boolean).join(", ")}. Complétalo en Facturación › Clientes o quedará un espacio en blanco.
                      </p>
                    )}
                  </>
                )}

                {step >= 2 && step < last && (
                  <>
                    <h2 className="text-base font-semibold">{qSteps[step - 2]}</h2>
                    {stepFields.map((f) => (
                      <Field key={f.key} label={`${f.label}${f.required ? "" : " (opcional)"}`} hint={f.help}>
                        {input(f)}
                      </Field>
                    ))}
                  </>
                )}

                {step === last && (
                  <>
                    <h2 className="text-base font-semibold">Revisa y guarda</h2>
                    <Field label="Título del documento">
                      <Input value={title} placeholder={autoTitle} onChange={(e) => setTitle(e.target.value)} />
                    </Field>
                    <p className="text-sm text-[var(--text-secondary)]">Se guarda como borrador. Desde el documento lo envías al cliente para que lo acepte con un código que le llega por correo.</p>
                    {body.includes("__________") && <p className="text-sm text-[var(--warning,#b45309)]">Hay espacios en blanco (__________). Puedes guardar, pero no enviarlo hasta completarlos.</p>}
                  </>
                )}
              </motion.div>
            </AnimatePresence>

            {error && <div className="mt-[var(--space-4)]"><FormError>{error}</FormError></div>}

            <div className="mt-[var(--space-5)] flex items-center justify-between gap-2">
              <Button variant="ghost" disabled={step === 0} onClick={() => setStep((s) => Math.max(0, s - 1))}>
                <ArrowLeft className="size-4" /> Atrás
              </Button>
              {step < last ? (
                <Button disabled={!canNext} onClick={() => setStep((s) => s + 1)} title={stepMissing.length ? `Falta: ${stepMissing.join(", ")}` : undefined}>
                  Siguiente <ArrowRight className="size-4" />
                </Button>
              ) : (
                <Button loading={pending} onClick={save}>
                  <Check className="size-4" /> Guardar borrador
                </Button>
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="lg:sticky lg:top-4 lg:self-start">
        {template ? <ContractPreview body={body} /> : <p className="text-sm text-muted-foreground">Elige una plantilla para ver el contrato.</p>}
      </div>
    </div>
  );
}
