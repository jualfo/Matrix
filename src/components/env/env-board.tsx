"use client";
import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { EnvVariables } from "@/components/arc/blocks/env-variables/env-variables";
import type { EnvVariable } from "@/components/arc/blocks/env-variables/env-variables-data";
import { setEnvAccess, syncEnvVariables } from "@/lib/actions/env-vars";

type Row = EnvVariable & { projectIds: string[] };
type Project = { id: string; name: string; color: string };

/** El bloque de Arc guarda en Matrix al pulsar «Guardar» (cifrado); los valores sensibles nunca vuelven al navegador. */
export function EnvBoard({ rows, projectId, projectName, projects, library }: { rows: Row[]; projectId?: string; projectName: string; projects?: Project[]; library?: Row[] }) {
  const router = useRouter();
  const latest = useRef<EnvVariable[]>(rows);
  return (
    <div className="grid gap-4">
      <EnvVariables
        key={rows.map((r) => r.id + r.updated).join()}
        variables={rows}
        project={projectName}
        title={projectId ? "Variables del proyecto" : "Biblioteca de variables"}
        sampleDotenv=""
        onChange={(v) => {
          latest.current = v;
        }}
        onRedeploy={async () => {
          const r = await syncEnvVariables(projectId ?? null, latest.current);
          if (!r.ok) throw new Error(r.error);
          router.refresh();
        }}
      />
      {!projectId && projects && <AccessMatrix rows={rows} projects={projects} />}
      {projectId && library && <LinkFromLibrary projectId={projectId} library={library.filter((l) => !l.projectIds.includes(projectId))} />}
    </div>
  );
}

/** Qué proyectos pueden usar cada variable de la biblioteca. */
function AccessMatrix({ rows, projects }: { rows: Row[]; projects: Project[] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  if (!rows.length || !projects.length) return null;
  return (
    <section className="overflow-x-auto rounded-2xl border border-border">
      <div className="border-b border-border px-4 py-3">
        <h2 className="text-sm font-semibold">Acceso por proyecto</h2>
        <p className="text-xs text-muted-foreground">Marca qué proyectos pueden usar cada variable. Dentro del proyecto aparecen en «Variables de entorno».</p>
      </div>
      <table className="w-full text-xs">
        <thead>
          <tr className="text-left text-muted-foreground">
            <th className="sticky left-0 bg-background px-4 py-2 font-medium">Variable</th>
            {projects.map((p) => (
              <th key={p.id} className="px-2 py-2 text-center font-medium">
                <span className="inline-flex items-center gap-1 whitespace-nowrap">
                  <span className="size-2 rounded-full" style={{ background: p.color }} />
                  {p.name}
                </span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {rows.map((r) => (
            <tr key={r.id}>
              <td className="sticky left-0 bg-background px-4 py-2 font-mono">
                {r.key}
                <span className="ml-1 font-sans text-[10px] text-muted-foreground">{r.environments.map((e) => (e === "production" ? "prod" : e === "preview" ? "prev" : "dev")).join("·")}</span>
              </td>
              {projects.map((p) => {
                const on = r.projectIds.includes(p.id);
                return (
                  <td key={p.id} className="px-2 py-2 text-center">
                    <input
                      type="checkbox"
                      checked={on}
                      disabled={pending}
                      aria-label={`${r.key} en ${p.name}`}
                      className="size-4 accent-[var(--brand)]"
                      onChange={() =>
                        start(async () => {
                          await setEnvAccess(p.id, [r.id], !on);
                          router.refresh();
                        })
                      }
                    />
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

function LinkFromLibrary({ projectId, library }: { projectId: string; library: Row[] }) {
  const router = useRouter();
  const [sel, setSel] = useState<string[]>([]);
  const [pending, start] = useTransition();
  if (!library.length) return null;
  return (
    <section className="grid gap-2 rounded-2xl border border-border p-4">
      <h2 className="text-sm font-semibold">Usar variables de la biblioteca</h2>
      <p className="text-xs text-muted-foreground">Comparte una variable entre proyectos sin copiarla: si cambia en la biblioteca, cambia en todos.</p>
      <div className="flex flex-wrap gap-1.5">
        {library.map((l) => {
          const on = sel.includes(l.id);
          return (
            <button key={l.id} type="button" aria-pressed={on} onClick={() => setSel((s) => (on ? s.filter((x) => x !== l.id) : [...s, l.id]))} className={`rounded-md border px-2 py-1 font-mono text-xs ${on ? "border-brand bg-brand/15 text-foreground" : "border-border text-muted-foreground hover:text-foreground"}`}>
              {l.key}
            </button>
          );
        })}
      </div>
      <div>
        <button
          type="button"
          disabled={!sel.length || pending}
          onClick={() =>
            start(async () => {
              await setEnvAccess(projectId, sel, true);
              setSel([]);
              router.refresh();
            })
          }
          className="rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground disabled:opacity-50"
        >
          {pending ? "Añadiendo…" : `Añadir ${sel.length || ""} al proyecto`}
        </button>
      </div>
    </section>
  );
}
