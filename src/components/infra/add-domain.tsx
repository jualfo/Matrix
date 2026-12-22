"use client";
import { FormError } from "@/components/ui/form-error";
import { useActionState, useMemo, useState } from "react";
import { createSubdomain, linkDomainToProject } from "@/lib/actions/infra";
import type { ActionState } from "@/lib/actions/result";
import type { Lookups } from "@/components/infra/forms";
import { DomainForm } from "@/components/infra/forms";
import { Field, Input, Select } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit";
import { cn } from "@/lib/utils";
import { Checkbox } from "@/components/ui/checkbox";

type Mode = "existente" | "subdominio" | "nuevo";

export function AddDomain({ lookups, projectId, godaddy }: { lookups: Lookups; projectId?: string; godaddy: boolean }) {
  const roots = lookups.domains.filter((d) => !d.parentId);
  const [mode, setMode] = useState<Mode>(lookups.domains.length ? (projectId ? "existente" : "subdominio") : "nuevo");
  const [parentId, setParentId] = useState(roots[0]?.id ?? "");
  const [label, setLabel] = useState("");
  const [serverId, setServerId] = useState(lookups.domains.find((d) => d.id === parentId)?.serverId ?? lookups.servers[0]?.id ?? "");
  const [state, action] = useActionState<ActionState, FormData>(createSubdomain, undefined);
  const parent = lookups.domains.find((d) => d.id === parentId);
  const server = lookups.servers.find((s) => s.id === serverId);
  const available = useMemo(() => lookups.domains.filter((d) => d.projectId !== projectId), [lookups.domains, projectId]);

  const tabs: { id: Mode; label: string; hint: string }[] = [
    { id: "existente", label: "Uno que ya está en Matrix", hint: "Vincula un dominio o subdominio registrado" },
    { id: "subdominio", label: "Subdominio", hint: "p. ej. matrix.juliojimenezdev.com" },
    { id: "nuevo", label: "Dominio nuevo", hint: "Uno que aún no está en Matrix" },
  ];

  return (
    <div className="grid gap-5">
      <div className="grid gap-2 sm:grid-cols-3">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setMode(t.id)}
            disabled={t.id !== "nuevo" && !lookups.domains.length}
            className={cn("rounded-lg border border-border p-3 text-left transition-colors disabled:opacity-40", mode === t.id ? "border-primary bg-primary/10" : "hover:bg-accent/50")}
          >
            <p className="text-[13px] font-medium">{t.label}</p>
            <p className="text-xs text-muted-foreground">{t.hint}</p>
          </button>
        ))}
      </div>

      {mode === "existente" && (
        <form action={linkDomainToProject} className="grid gap-3 grid-cols-[repeat(auto-fit,minmax(min(100%,11rem),1fr))] sm:items-end">
          <Field label="Dominio">
            <Select name="domainId" required>
              {available.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                  {d.projectId ? ` (en ${lookups.projects.find((p) => p.id === d.projectId)?.name ?? "otro proyecto"})` : ""}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Proyecto">
            <Select name="projectId" defaultValue={projectId ?? lookups.projects[0]?.id} required>
              {lookups.projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </Select>
          </Field>
          <SubmitButton>Vincular</SubmitButton>
        </form>
      )}

      {mode === "subdominio" && (
        <form action={action} className="grid gap-3">
          <div className="grid gap-3 lg:grid-cols-[12rem_minmax(0,1fr)]">
            <Field label="Subdominio">
              <Input name="label" value={label} onChange={(e) => setLabel(e.target.value.toLowerCase().replace(/\s/g, ""))} placeholder="matrix" required className="font-mono" />
            </Field>
            <Field label="De">
              <Select
                name="parentId"
                value={parentId}
                onChange={(e) => {
                  setParentId(e.target.value);
                  const srv = lookups.domains.find((d) => d.id === e.target.value)?.serverId;
                  if (srv) setServerId(srv);
                }}
              >
                {lookups.domains.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <p className="font-mono text-sm">
            {label || "…"}.{parent?.name}
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Proyecto">
              <Select name="projectId" defaultValue={projectId ?? ""}>
                <option value="">Ninguno</option>
                {lookups.projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Servidor">
              <Select name="serverId" value={serverId} onChange={(e) => setServerId(e.target.value)}>
                <option value="">—</option>
                {lookups.servers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.host})
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <label className={cn("flex items-center gap-2 text-xs", godaddy ? "text-foreground" : "text-muted-foreground")}>
            <Checkbox name="dns" disabled={!godaddy || !server} defaultChecked={godaddy} />
            {godaddy ? `Crear el registro A en GoDaddy apuntando a ${server?.host ?? "el servidor"}` : "Conecta GoDaddy en Dominios y DNS para crear el registro DNS desde aquí"}
          </label>
          <label className="flex items-center gap-2 text-xs text-muted-foreground">
            <Checkbox name="monitor" defaultChecked /> Vigilar que la web responda (cada 5 min)
          </label>
          <FormError>{state?.error}</FormError>
          <div className="flex justify-end">
            <SubmitButton>Crear subdominio</SubmitButton>
          </div>
        </form>
      )}

      {mode === "nuevo" && <DomainForm lookups={lookups} projectId={projectId} />}
    </div>
  );
}
