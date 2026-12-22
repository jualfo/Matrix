"use client";
import { FormError } from "@/components/ui/form-error";
import { ColorField } from "@/components/ui/color";
import { useActionState } from "react";
import { createProject, updateProject } from "@/lib/actions/projects";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit";
import type { Project } from "@/db/schema";

export const PROJECT_COLORS = ["#22c55e", "#3b82f6", "#a855f7", "#f97316", "#ef4444", "#eab308", "#14b8a6", "#ec4899", "#64748b"];

export const STATUS_LABELS = { active: "Activo", paused: "En pausa", done: "Terminado", archived: "Archivado" } as const;

export function ProjectForm({ project, clients = [], servers = [] }: { project?: Project; clients?: { id: string; name: string }[]; servers?: { id: string; name: string; host: string }[] }) {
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
        <ColorField initial={project?.color ?? PROJECT_COLORS[0]} palette={PROJECT_COLORS} />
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
          <Field label="Servidor (texto)">
            <Input name="server" defaultValue={project?.server ?? ""} placeholder="VPS Hostinger" />
          </Field>
        </div>
        <div className="mt-4 grid gap-4 sm:grid-cols-[1fr_2fr]">
          <Field label="Código en el servidor" hint="Para ver y editar sus archivos desde Matrix">
            <Select name="serverId" defaultValue={project?.serverId ?? ""}>
              <option value="">— ninguno —</option>
              {servers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.host})
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Ruta de la carpeta" hint="Ruta absoluta, p. ej. /home/juliojimenezdev.com/matrix-app">
            <Input name="serverPath" defaultValue={project?.serverPath ?? ""} placeholder="/var/www/mi-proyecto" className="font-mono text-xs" />
            {fe.serverPath && <p className="text-xs text-destructive">{fe.serverPath}</p>}
          </Field>
        </div>
      </details>
      <FormError>{state?.error}</FormError>
      {state?.ok && <p className="text-xs text-success">Cambios guardados.</p>}
      <div className="flex justify-end">
        <SubmitButton>{project ? "Guardar cambios" : "Crear proyecto"}</SubmitButton>
      </div>
    </form>
  );
}
