"use client";
import { useActionState, useState } from "react";
import { saveDomain, saveMonitor, saveServer } from "@/lib/actions/infra";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit";
import type { Domain, Monitor, Server } from "@/db/schema";

export type Lookups = {
  servers: { id: string; name: string; host?: string }[];
  projects: { id: string; name: string }[];
  domains: { id: string; name: string; parentId: string | null; projectId: string | null; serverId: string | null }[];
};

export function ServerForm({ server }: { server?: Server }) {
  const [state, action] = useActionState(saveServer, undefined);
  const [auth, setAuth] = useState<"key" | "password">(server?.authMethod ?? "key");
  return (
    <form action={action} className="grid gap-4" autoComplete="off">
      {server && <input type="hidden" name="id" value={server.id} />}
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Nombre">
          <Input name="name" defaultValue={server?.name} required placeholder="Tyson (VPS Hostinger)" />
        </Field>
        <Field label="Proveedor">
          <Input name="provider" defaultValue={server?.provider ?? ""} placeholder="Hostinger" />
        </Field>
        <Field label="Sistema / panel">
          <Input name="os" defaultValue={server?.os ?? ""} placeholder="Ubuntu 22.04 · CyberPanel" />
        </Field>
      </div>
      <div className="grid gap-4 grid-cols-[repeat(auto-fit,minmax(min(100%,11rem),1fr))]">
        <Field label="Host o IP">
          <Input name="host" defaultValue={server?.host} required placeholder="203.0.113.10" />
        </Field>
        <Field label="Puerto">
          <Input name="port" type="number" defaultValue={server?.port ?? 22} />
        </Field>
        <Field label="Usuario">
          <Input name="username" defaultValue={server?.username ?? "root"} />
        </Field>
      </div>
      <div className="grid gap-4 grid-cols-[repeat(auto-fit,minmax(min(100%,11rem),1fr))]">
        <Field label="Acceso">
          <Select name="authMethod" value={auth} onChange={(e) => setAuth(e.target.value as "key" | "password")}>
            <option value="key">Llave SSH</option>
            <option value="password">Contraseña</option>
          </Select>
        </Field>
        <Field label={auth === "key" ? "Llave privada" : "Contraseña"} hint={server?.vaultItemId ? "Ya hay una credencial en el Vault. Déjalo vacío para mantenerla." : "Se guarda cifrada en el Vault."}>
          {auth === "key" ? (
            <Textarea name="credential" rows={4} className="font-mono text-xs" placeholder="-----BEGIN OPENSSH PRIVATE KEY-----" spellCheck={false} />
          ) : (
            <Input name="credential" type="password" autoComplete="new-password" />
          )}
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="URL del panel">
          <Input name="panelUrl" defaultValue={server?.panelUrl ?? ""} placeholder="https://ip:8090" />
        </Field>
        <Field label="Etiquetas" hint="Separadas por comas">
          <Input name="tags" defaultValue={server?.tags.join(", ")} placeholder="producción, clientes" />
        </Field>
      </div>
      <Field label="Notas">
        <Textarea name="notes" defaultValue={server?.notes ?? ""} rows={3} />
      </Field>
      {state?.error && <p className="text-xs text-destructive">{state.error}</p>}
      <div className="flex justify-end">
        <SubmitButton>{server ? "Guardar" : "Añadir servidor"}</SubmitButton>
      </div>
    </form>
  );
}

export function DomainForm({ domain, lookups, projectId }: { domain?: Domain; lookups: Lookups; projectId?: string }) {
  const [state, action] = useActionState(saveDomain, undefined);
  return (
    <form action={action} className="grid gap-4">
      {domain && <input type="hidden" name="id" value={domain.id} />}
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Dominio">
          <Input name="name" defaultValue={domain?.name} required placeholder="gandercorp.com" />
        </Field>
        <Field label="Registrador">
          <Input name="registrar" defaultValue={domain?.registrar ?? ""} placeholder="GoDaddy" />
        </Field>
        <Field label="Vence">
          <Input type="date" name="expiresAt" defaultValue={domain?.expiresAt ?? ""} />
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Proyecto">
          <Select name="projectId" defaultValue={domain?.projectId ?? projectId ?? ""}>
            <option value="">Ninguno</option>
            {lookups.projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Servidor donde está alojado">
          <Select name="serverId" defaultValue={domain?.serverId ?? ""}>
            <option value="">—</option>
            {lookups.servers.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <Field label="Notas">
        <Textarea name="notes" defaultValue={domain?.notes ?? ""} rows={2} />
      </Field>
      {!domain && (
        <label className="flex items-center gap-2 text-xs text-muted-foreground">
          <input type="checkbox" name="monitor" defaultChecked /> Vigilar que la web responda (monitor HTTPS cada 5 min)
        </label>
      )}
      {state?.error && <p className="text-xs text-destructive">{state.error}</p>}
      <div className="flex justify-end">
        <SubmitButton>{domain ? "Guardar" : "Añadir y revisar"}</SubmitButton>
      </div>
    </form>
  );
}

export function MonitorForm({ monitor, lookups }: { monitor?: Monitor; lookups: Lookups }) {
  const [state, action] = useActionState(saveMonitor, undefined);
  const [kind, setKind] = useState<Monitor["kind"]>(monitor?.kind ?? "http");
  return (
    <form action={action} className="grid gap-4">
      {monitor && <input type="hidden" name="id" value={monitor.id} />}
      <div className="grid gap-4 grid-cols-[repeat(auto-fit,minmax(min(100%,11rem),1fr))]">
        <Field label="Nombre">
          <Input name="name" defaultValue={monitor?.name} required placeholder="Tienda La Ibérica" />
        </Field>
        <Field label="Tipo">
          <Select name="kind" value={kind} onChange={(e) => setKind(e.target.value as Monitor["kind"])}>
            <option value="http">Web (HTTP)</option>
            <option value="tcp">Puerto (TCP)</option>
            <option value="ssl">Certificado SSL</option>
          </Select>
        </Field>
      </div>
      <Field label={kind === "http" ? "URL" : kind === "tcp" ? "Host:puerto" : "Dominio"}>
        <Input name="target" defaultValue={monitor?.target} required placeholder={kind === "http" ? "https://ejemplo.com/salud" : kind === "tcp" ? "203.0.113.10:3306" : "ejemplo.com"} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Cada">
          <Select name="intervalSec" defaultValue={String(monitor?.intervalSec ?? 300)}>
            <option value="60">1 minuto</option>
            <option value="300">5 minutos</option>
            <option value="900">15 minutos</option>
            <option value="3600">1 hora</option>
            <option value="86400">1 día</option>
          </Select>
        </Field>
        {kind === "http" && (
          <>
            <Field label="Código esperado" hint="Vacío = cualquier 2xx/3xx">
              <Input name="expectStatus" type="number" defaultValue={monitor?.expectStatus ?? ""} />
            </Field>
            <Field label="Texto que debe aparecer">
              <Input name="keyword" defaultValue={monitor?.keyword ?? ""} />
            </Field>
          </>
        )}
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Proyecto">
          <Select name="projectId" defaultValue={monitor?.projectId ?? ""}>
            <option value="">Ninguno</option>
            {lookups.projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Servidor">
          <Select name="serverId" defaultValue={monitor?.serverId ?? ""}>
            <option value="">—</option>
            {lookups.servers.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      {state?.error && <p className="text-xs text-destructive">{state.error}</p>}
      <div className="flex justify-end">
        <SubmitButton>{monitor ? "Guardar" : "Crear y comprobar"}</SubmitButton>
      </div>
    </form>
  );
}
