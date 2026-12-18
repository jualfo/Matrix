"use client";
import { useActionState } from "react";
import { createProject, updateProject } from "@/lib/actions/projects";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit";
import type { Project } from "@/db/schema";

export const PROJECT_COLORS = ["#22c55e", "#3b82f6", "#a855f7", "#f97316", "#ef4444", "#eab308", "#14b8a6", "#ec4899", "#64748b"];

export const STATUS_LABELS = { active: "Activo", paused: "En pausa", done: "Terminado", archived: "Archivado" } as const;

export function ProjectForm({ project, clients = [] }: { project?: Project; clients?: { id: string; name: string }[] }) {
  const [state, action] = useActionState(project ? updateProject : createProject, undefined);
  const fe = state?.fieldErrors ?? {};
  return (
    <form action={action} className="grid gap-4">
      {project && <input type="hidden" name="id" value={project.id} />}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Nombre">
          <Input name="name" defaultValue={project?.name} required autoFocus={!project} placeholder="Tienda La Ibérica" />
          {fe.name && <p className="text-xs text-destructive">{fe.name}</p>}
        </Field>
        <Field label="Cliente" hint={clients.length ? "Elige uno de Facturación para unir facturas y correos" : undefined}>
          {clients.length > 0 ? (
            <div className="grid grid-cols-2 gap-2">
              <Select name="clientId" defaultValue={project?.clientId ?? ""}>
                <option value="">—</option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
              <Input name="client" defaultValue={project?.client ?? ""} placeholder="o escríbelo" />
            </div>
          ) : (
            <Input name="client" defaultValue={project?.client ?? ""} placeholder="Opcional" />
          )}
        </Field>
      </div>
      <Field label="Descripción">
        <Textarea name="description" defaultValue={project?.description ?? ""} placeholder="Qué es y qué hay que entregar" />
      </Field>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Fecha de entrega">
          <Input type="date" name="dueDate" defaultValue={project?.dueDate ?? ""} />
        </Field>
        {project && (
          <Field label="Estado">
            <Select name="status" defaultValue={project.status}>
              {Object.entries(STATUS_LABELS).map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </Select>
          </Field>
        )}
        <Field label="Color">
          <div className="flex min-h-9 flex-wrap items-center gap-2">
            {PROJECT_COLORS.map((c, i) => (
              <label key={c} className="cursor-pointer" title={c}>
                <input
                  type="radio"
                  name="color" aria-label={`Color ${c}`}
                  value={c}
                  defaultChecked={project ? project.color === c : i === 0}
                  className="peer sr-only"
                />
                <span
                  className="block size-5 rounded-full ring-offset-2 ring-offset-background peer-checked:ring-2 peer-checked:ring-foreground peer-focus-visible:ring-2"
                  style={{ background: c }}
                />
              </label>
            ))}
          </div>
        </Field>
      </div>
      <details className="group rounded-lg border border-border p-3" open={!!project}>
        <summary className="cursor-pointer text-xs font-medium text-muted-foreground">Conexiones (repo, dominio, servidor)</summary>
        <div className="mt-3 grid gap-4 sm:grid-cols-3">
          <Field label="Repositorio GitHub" hint="usuario/repo">
            <Input name="repo" defaultValue={project?.repo ?? ""} placeholder="jualfo/matrix" />
          </Field>
          <Field label="Dominio">
            <Input name="domain" defaultValue={project?.domain ?? ""} placeholder="ejemplo.com" />
          </Field>
          <Field label="Servidor">
            <Input name="server" defaultValue={project?.server ?? ""} placeholder="VPS Hostinger" />
          </Field>
        </div>
      </details>
      {state?.error && <p className="text-xs text-destructive">{state.error}</p>}
      {state?.ok && <p className="text-xs text-success">Cambios guardados.</p>}
      <div className="flex justify-end">
        <SubmitButton>{project ? "Guardar cambios" : "Crear proyecto"}</SubmitButton>
      </div>
    </form>
  );
}
