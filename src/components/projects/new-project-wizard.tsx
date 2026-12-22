"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { MultiStepForm } from "@/components/arc/multi-step-form/multi-step-form";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { createProjectWizard } from "@/lib/actions/projects";
import { PROJECT_COLORS } from "./project-form";

type Opt = { id: string; name: string };
type Where = "none" | "server" | "ftp";

const KINDS = [
  { id: "web", label: "Web corporativa" },
  { id: "tienda", label: "Tienda online" },
  { id: "sistema", label: "Sistema o app" },
  { id: "soporte", label: "Soporte / iguala" },
  { id: "otro", label: "Otro" },
] as const;

/** Proyecto nuevo paso a paso (Arc multi-step form): lo básico, entrega, código y dónde vive. */
export function NewProjectWizard({ clients, servers }: { clients: Opt[]; servers: (Opt & { host: string })[] }) {
  const router = useRouter();
  const [v, setV] = useState({
    name: "",
    clientId: "",
    client: "",
    color: PROJECT_COLORS[1],
    description: "",
    kind: "web",
    starterTasks: true,
    dueDate: "",
    repo: "",
    domain: "",
    where: "none" as Where,
    serverId: servers[0]?.id ?? "",
    serverPath: "",
    ftpProtocol: "ftps",
    ftpHost: "",
    ftpPort: "",
    ftpUser: "",
    ftpPassword: "",
    ftpPath: "/public_html",
  });
  const set = <K extends keyof typeof v>(k: K) => (e: { target: { value: string } }) => setV((s) => ({ ...s, [k]: e.target.value }));

  const steps = [
    {
      id: "basico",
      title: "Lo básico",
      description: "Cómo se llama y para quién es.",
      content: (
        <div className="grid gap-3">
          <Field label="Nombre del proyecto">
            <Input value={v.name} onChange={set("name")} required minLength={2} placeholder="Tienda La Ibérica" autoFocus />
          </Field>
          <Field label="Cliente">
            <div className="grid gap-2 sm:grid-cols-2">
              {clients.length > 0 && (
                <Select value={v.clientId} onChange={set("clientId")} aria-label="Cliente de Facturación">
                  <option value="">— De Facturación —</option>
                  {clients.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </Select>
              )}
              <Input value={v.client} onChange={set("client")} placeholder={clients.length ? "o escríbelo" : "Opcional"} />
            </div>
          </Field>
          <Field label="Color">
            <div className="flex flex-wrap gap-2">
              {PROJECT_COLORS.map((c) => (
                <button key={c} type="button" onClick={() => setV((s) => ({ ...s, color: c }))} aria-pressed={v.color === c} aria-label={`Color ${c}`} className={`size-7 rounded-full border-2 ${v.color === c ? "border-foreground" : "border-transparent"}`} style={{ background: c }} />
              ))}
            </div>
          </Field>
        </div>
      ),
    },
    {
      id: "trabajo",
      title: "El trabajo",
      description: "Qué es y para cuándo.",
      content: (
        <div className="grid gap-3">
          <Field label="Tipo de proyecto">
            <div className="flex flex-wrap gap-1.5">
              {KINDS.map((k) => (
                <button key={k.id} type="button" aria-pressed={v.kind === k.id} onClick={() => setV((s) => ({ ...s, kind: k.id }))} className={`rounded-md border px-2.5 py-1.5 text-xs ${v.kind === k.id ? "border-brand bg-brand/15 text-foreground" : "border-border text-muted-foreground hover:text-foreground"}`}>
                  {k.label}
                </button>
              ))}
            </div>
          </Field>
          {v.kind !== "otro" && (
            <label className="flex items-center gap-2 text-xs">
              <input type="checkbox" checked={v.starterTasks} onChange={(e) => setV((s) => ({ ...s, starterTasks: e.target.checked }))} className="size-4 accent-[var(--brand)]" />
              Crear las tareas iniciales típicas de este tipo de proyecto
            </label>
          )}
          <Field label="Fecha de entrega (opcional)">
            <Input type="date" value={v.dueDate} onChange={set("dueDate")} />
          </Field>
          <Field label="Descripción (opcional)">
            <Textarea rows={3} value={v.description} onChange={set("description")} placeholder="Alcance, acuerdos, lo que haga falta recordar." />
          </Field>
        </div>
      ),
    },
    {
      id: "codigo",
      title: "Código y dominio",
      description: "Para unir GitHub, DNS y monitoreo. Todo opcional.",
      content: (
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Repositorio de GitHub">
            <Input value={v.repo} onChange={set("repo")} placeholder="jualfo/mi-proyecto" />
          </Field>
          <Field label="Dominio">
            <Input value={v.domain} onChange={set("domain")} placeholder="midominio.com" />
          </Field>
        </div>
      ),
    },
    {
      id: "donde",
      title: "Dónde vive",
      description: "Para ver y editar sus archivos desde Matrix.",
      content: (
        <div className="grid gap-3">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ["none", "Aún no / no aplica"],
                ["server", "En un servidor de Infra"],
                ["ftp", "Hosting con FTP / SFTP"],
              ] as const
            ).map(([k, l]) => (
              <button key={k} type="button" aria-pressed={v.where === k} onClick={() => setV((s) => ({ ...s, where: k }))} className={`rounded-md border px-2.5 py-1.5 text-xs ${v.where === k ? "border-brand bg-brand/15 text-foreground" : "border-border text-muted-foreground hover:text-foreground"}`}>
                {l}
              </button>
            ))}
          </div>
          {v.where === "server" &&
            (servers.length ? (
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Servidor">
                  <Select value={v.serverId} onChange={set("serverId")}>
                    {servers.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.host})
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Carpeta del proyecto">
                  <Input value={v.serverPath} onChange={set("serverPath")} placeholder="/home/midominio.com/public_html" required pattern="/.*" />
                </Field>
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">No tienes servidores en Infra todavía.</p>
            ))}
          {v.where === "ftp" && (
            <div className="grid gap-3">
              <div className="grid gap-3 sm:grid-cols-[9rem_1fr_6rem]">
                <Field label="Protocolo">
                  <Select value={v.ftpProtocol} onChange={set("ftpProtocol")}>
                    <option value="ftps">FTPS</option>
                    <option value="sftp">SFTP</option>
                    <option value="ftp">FTP sin cifrar</option>
                  </Select>
                </Field>
                <Field label="Servidor">
                  <Input value={v.ftpHost} onChange={set("ftpHost")} placeholder="ftp.midominio.com" required autoComplete="off" />
                </Field>
                <Field label="Puerto">
                  <Input value={v.ftpPort} onChange={set("ftpPort")} inputMode="numeric" placeholder={v.ftpProtocol === "sftp" ? "22" : "21"} />
                </Field>
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <Field label="Usuario">
                  <Input value={v.ftpUser} onChange={set("ftpUser")} required autoComplete="off" />
                </Field>
                <Field label="Contraseña">
                  <Input type="password" value={v.ftpPassword} onChange={set("ftpPassword")} required autoComplete="new-password" />
                </Field>
                <Field label="Carpeta">
                  <Input value={v.ftpPath} onChange={set("ftpPath")} required />
                </Field>
              </div>
              <p className="text-[11px] text-muted-foreground">La contraseña se guarda cifrada. Puedes probar la conexión luego en Ajustes del proyecto.</p>
            </div>
          )}
        </div>
      ),
    },
    {
      id: "revisar",
      title: "Revisar",
      description: "Así quedará. Todo se puede cambiar luego en Ajustes.",
      content: (
        <dl className="grid gap-1.5 text-sm">
          {[
            ["Nombre", v.name || "—"],
            ["Cliente", clients.find((c) => c.id === v.clientId)?.name ?? (v.client || "Propio")],
            ["Tipo", `${KINDS.find((k) => k.id === v.kind)?.label}${v.kind !== "otro" && v.starterTasks ? " · con tareas iniciales" : ""}`],
            ["Entrega", v.dueDate ? v.dueDate.split("-").reverse().join("/") : "Sin fecha"],
            ["Repo / dominio", [v.repo, v.domain].filter(Boolean).join(" · ") || "—"],
            ["Archivos", v.where === "server" ? `${servers.find((s) => s.id === v.serverId)?.name}:${v.serverPath}` : v.where === "ftp" ? `${v.ftpProtocol.toUpperCase()} ${v.ftpUser}@${v.ftpHost}${v.ftpPath}` : "—"],
          ].map(([k, val]) => (
            <div key={k} className="flex gap-3">
              <dt className="w-28 shrink-0 text-muted-foreground">{k}</dt>
              <dd className="min-w-0 break-words">{val}</dd>
            </div>
          ))}
        </dl>
      ),
    },
  ];

  return (
    <MultiStepForm
      steps={steps}
      completeLabel="Crear proyecto"
      successTitle="Proyecto creado"
      successNote="Abriendo su hub…"
      onComplete={async () => {
        const fd = new FormData();
        const put = (k: string, val: string) => val && fd.set(k, val);
        put("name", v.name);
        put("clientId", v.clientId);
        put("client", v.client);
        fd.set("color", v.color);
        put("description", v.description);
        fd.set("kind", v.kind);
        if (v.starterTasks && v.kind !== "otro") fd.set("starterTasks", "1");
        put("dueDate", v.dueDate);
        put("repo", v.repo);
        put("domain", v.domain);
        if (v.where === "server") {
          put("serverId", v.serverId);
          put("serverPath", v.serverPath);
        }
        if (v.where === "ftp") {
          fd.set("ftpProtocol", v.ftpProtocol);
          put("ftpHost", v.ftpHost);
          put("ftpPort", v.ftpPort);
          put("ftpUser", v.ftpUser);
          put("ftpPassword", v.ftpPassword);
          put("ftpPath", v.ftpPath);
        }
        const r = await createProjectWizard(fd);
        if (!r.ok) throw new Error(r.error);
        router.push(`/proyectos/${r.slug}`);
      }}
    />
  );
}
