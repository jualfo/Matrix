"use client";
import { useActionState, useState } from "react";
import { Check, Copy } from "lucide-react";
import { createApiKey, createWebhook, saveLibraryEntry, type SecretState } from "@/lib/actions/dev";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit";
import { Button } from "@/components/ui/button";

export function SecretOnce({ value, note }: { value: string; note: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="grid gap-2 rounded-lg border border-warning/40 bg-warning/10 p-3">
      <p className="text-xs text-warning">{note}</p>
      <div className="flex gap-2">
        <code className="flex-1 break-all rounded bg-black/30 px-2 py-1.5 font-mono text-xs">{value}</code>
        <Button
          size="sm"
          variant="outline"
          onClick={() => {
            navigator.clipboard.writeText(value);
            setCopied(true);
          }}
        >
          {copied ? <Check /> : <Copy />}
        </Button>
      </div>
    </div>
  );
}

export function ApiKeyForm({ projects }: { projects: { id: string; name: string }[] }) {
  const [state, action] = useActionState<SecretState, FormData>(createApiKey, undefined);
  return (
    <div className="@container grid grid-cols-1 gap-3">
      <form action={action} className="grid grid-cols-1 gap-3 @md:grid-cols-2 @md:items-end @4xl:grid-cols-[minmax(0,1fr)_10rem_12rem_8rem_auto]">
        <Field label="Nombre">
          <Input name="name" required placeholder="Home Assistant" />
        </Field>
        <Field label="Permisos">
          <Select name="scope" defaultValue="read">
            <option value="read">Solo lectura</option>
            <option value="write">Lectura y escritura</option>
          </Select>
        </Field>
        <Field label="Limitar a proyecto">
          <Select name="projectId" defaultValue="">
            <option value="">Todos</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Caduca (días)">
          <Input name="days" type="number" min={0} defaultValue={0} />
        </Field>
        <SubmitButton>Crear llave</SubmitButton>
      </form>
      {state?.error && <p className="text-xs text-destructive">{state.error}</p>}
      {state?.secret && <SecretOnce value={state.secret} note="Copia la llave ahora: no se volverá a mostrar." />}
    </div>
  );
}

export const EVENT_GROUPS: { label: string; events: string[] }[] = [
  { label: "Todo", events: ["*"] },
  { label: "Tareas", events: ["task.*"] },
  { label: "Proyectos", events: ["project.*"] },
  { label: "Facturas y cobros", events: ["invoice.*"] },
  { label: "Vault", events: ["vault.*"] },
  { label: "Accesos y seguridad", events: ["login.*", "2fa.*", "terminal.*"] },
  { label: "Correo", events: ["mail.*"] },
  { label: "Calendario", events: ["event.*"] },
  { label: "Reservas", events: ["booking.*"] },
];

export function WebhookForm({ projects }: { projects: { id: string; name: string }[] }) {
  const [state, action] = useActionState<SecretState, FormData>(createWebhook, undefined);
  return (
    <div className="@container grid grid-cols-1 gap-3">
      <form action={action} className="grid gap-3">
        <div className="grid grid-cols-1 gap-3 @3xl:grid-cols-[14rem_minmax(0,1fr)_12rem]">
          <Field label="Nombre">
            <Input name="name" required placeholder="Avisos a Home Assistant" />
          </Field>
          <Field label="URL">
            <Input name="url" type="url" required placeholder="https://…" />
          </Field>
          <Field label="Proyecto">
            <Select name="projectId" defaultValue="">
              <option value="">Todos</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <div className="flex flex-wrap gap-3">
          {EVENT_GROUPS.map((g) => (
            <label key={g.label} className="flex items-center gap-1.5 text-xs">
              <input type="checkbox" name="events" value={g.events.join(",")} defaultChecked={g.label === "Tareas"} /> {g.label}
            </label>
          ))}
        </div>
        <div className="flex justify-end">
          <SubmitButton>Crear webhook</SubmitButton>
        </div>
      </form>
      {state?.error && <p className="text-xs text-destructive">{state.error}</p>}
      {state?.secret && <SecretOnce value={state.secret} note="Secreto para verificar la firma X-Matrix-Signature (HMAC-SHA256). Cópialo ahora." />}
    </div>
  );
}

export function LibraryForm({
  entry,
  projects,
  vault,
}: {
  entry?: { id: string; name: string; category: string | null; baseUrl: string | null; docsUrl: string | null; dashboardUrl: string | null; authType: string | null; vaultItemId: string | null; projectId: string | null; notes: string | null };
  projects: { id: string; name: string }[];
  vault: { id: string; name: string }[];
}) {
  const [state, action] = useActionState<SecretState, FormData>(saveLibraryEntry, undefined);
  return (
    <form action={action} className="grid gap-3" key={state?.ok && !entry ? "reset" : "f"}>
      {entry && <input type="hidden" name="id" value={entry.id} />}
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Nombre">
          <Input name="name" defaultValue={entry?.name} required placeholder="Stripe" />
        </Field>
        <Field label="Categoría">
          <Input name="category" defaultValue={entry?.category ?? ""} placeholder="Pagos" />
        </Field>
        <Field label="Autenticación">
          <Select name="authType" defaultValue={entry?.authType ?? "api_key"}>
            <option value="api_key">API key</option>
            <option value="bearer">Bearer token</option>
            <option value="oauth">OAuth</option>
            <option value="basic">Usuario y contraseña</option>
            <option value="none">Ninguna</option>
          </Select>
        </Field>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="URL base">
          <Input name="baseUrl" defaultValue={entry?.baseUrl ?? ""} placeholder="https://api.ejemplo.com/v1" />
        </Field>
        <Field label="Documentación">
          <Input name="docsUrl" defaultValue={entry?.docsUrl ?? ""} />
        </Field>
        <Field label="Panel">
          <Input name="dashboardUrl" defaultValue={entry?.dashboardUrl ?? ""} />
        </Field>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Credencial (Vault)">
          <Select name="vaultItemId" defaultValue={entry?.vaultItemId ?? ""}>
            <option value="">—</option>
            {vault.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Proyecto">
          <Select name="projectId" defaultValue={entry?.projectId ?? ""}>
            <option value="">General</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <Field label="Notas">
        <Textarea name="notes" defaultValue={entry?.notes ?? ""} rows={2} />
      </Field>
      {state?.error && <p className="text-xs text-destructive">{state.error}</p>}
      <div className="flex justify-end">
        <SubmitButton size="sm">{entry ? "Guardar" : "Añadir a la librería"}</SubmitButton>
      </div>
    </form>
  );
}

/** Crea una llave de lectura y escritura y muestra la URL del conector MCP para Claude. */
export function McpConnect({ base }: { base: string }) {
  const [state, action] = useActionState<SecretState, FormData>(createApiKey, undefined);
  return (
    <div className="@container grid grid-cols-1 gap-3">
      <form action={action} className="flex flex-wrap items-end gap-3">
        <input type="hidden" name="name" value="Claude (MCP)" />
        <input type="hidden" name="scope" value="write" />
        <input type="hidden" name="days" value="0" />
        <SubmitButton>Generar conector para Claude</SubmitButton>
        <span className="text-xs text-muted-foreground">Crea una llave nueva de lectura y escritura solo para Claude; puedes revocarla abajo cuando quieras.</span>
      </form>
      {state?.error && <p className="text-xs text-destructive">{state.error}</p>}
      {state?.secret && (
        <>
          <SecretOnce value={`${base}/api/mcp/k/${state.secret}`} note="URL del conector. Cópiala ahora: lleva la llave dentro y no se volverá a mostrar. No la compartas." />
          <ol className="grid gap-1 text-xs text-muted-foreground">
            <li>1. En Claude: Configuración › Conectores › Añadir conector personalizado.</li>
            <li>2. Nombre «Matrix» y pega la URL. No hace falta OAuth.</li>
            <li>
              3. En Claude Code: <code className="text-foreground">claude mcp add --transport http matrix {base}/api/mcp --header &quot;Authorization: Bearer {state.secret.slice(0, 6)}…&quot;</code>
            </li>
          </ol>
        </>
      )}
    </div>
  );
}
