"use client";
import { useActionState, useState } from "react";
import type { ActionState } from "@/lib/actions/result";
import { useRouter, useSearchParams } from "next/navigation";
import { Dices, Eye, EyeOff, Plus } from "lucide-react";
import { createVaultItem, generatePasswordAction } from "@/lib/actions/vault";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit";
import type { VaultKind } from "@/db/schema";

export const KIND_OPTIONS: { value: VaultKind; label: string }[] = [
  { value: "password", label: "Contraseña" },
  { value: "server", label: "Servidor" },
  { value: "api_key", label: "API key" },
  { value: "ssh_key", label: "Llave SSH" },
  { value: "note", label: "Nota segura" },
];

export function NewVaultItem({ projects, defaultKind }: { projects: { id: string; name: string }[]; defaultKind?: VaultKind }) {
  const params = useSearchParams();
  const router = useRouter();
  const [open, setOpen] = useState(params.get("nuevo") === "1");
  const [kind, setKind] = useState<VaultKind>(defaultKind ?? "password");
  const [secret, setSecret] = useState("");
  const [show, setShow] = useState(false);
  const [state, action] = useActionState(async (prev: ActionState, fd: FormData) => {
    const r = await createVaultItem(prev, fd);
    if (r?.ok) {
      setOpen(false);
      setSecret("");
      if (params.get("nuevo")) router.replace("/vault");
    }
    return r;
  }, undefined);

  const multiline = kind === "ssh_key" || kind === "note";

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>
          <Plus /> Guardar acceso
        </Button>
      </DialogTrigger>
      <DialogContent title="Guardar en el Vault" description="Se cifra antes de llegar a la base de datos." className="max-w-xl">
        <form action={action} className="grid gap-4" autoComplete="off">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Tipo">
              <Select name="kind" value={kind} onChange={(e) => setKind(e.target.value as VaultKind)}>
                {KIND_OPTIONS.map((k) => (
                  <option key={k.value} value={k.value}>
                    {k.label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Nombre">
              <Input name="name" required placeholder={kind === "server" ? "VPS Hostinger · root" : "WHM cPanel"} />
            </Field>
          </div>
          {kind !== "note" && (
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={kind === "server" ? "Usuario@host" : "Usuario"}>
                <Input name="username" placeholder={kind === "server" ? "root@mi-servidor" : "Opcional"} />
              </Field>
              <Field label={kind === "server" ? "Host / puerto" : "URL"}>
                <Input name="url" placeholder={kind === "server" ? "ssh://host:22" : "https://"} />
              </Field>
            </div>
          )}
          <Field label={kind === "note" ? "Nota" : kind === "ssh_key" ? "Llave privada" : kind === "api_key" ? "Key" : "Contraseña"}>
            {multiline ? (
              <Textarea name="secret" value={secret} onChange={(e) => setSecret(e.target.value)} required rows={6} className="font-mono text-xs" spellCheck={false} />
            ) : (
              <div className="flex gap-2">
                <Input
                  name="secret"
                  type={show ? "text" : "password"}
                  value={secret}
                  onChange={(e) => setSecret(e.target.value)}
                  required
                  className="font-mono"
                  spellCheck={false}
                />
                <Button type="button" variant="outline" size="icon" onClick={() => setShow(!show)} aria-label={show ? "Ocultar" : "Mostrar"}>
                  {show ? <EyeOff /> : <Eye />}
                </Button>
                {kind === "password" && (
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    aria-label="Generar contraseña"
                    onClick={async () => {
                      setSecret(await generatePasswordAction(24, true));
                      setShow(true);
                    }}
                  >
                    <Dices />
                  </Button>
                )}
              </div>
            )}
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Proyecto">
              <Select name="projectId" defaultValue="">
                <option value="">Ninguno</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Etiquetas" hint="Separadas por comas">
              <Input name="tags" placeholder="cliente, producción" />
            </Field>
          </div>
          {kind !== "note" && (
            <Field label="Notas (también cifradas)">
              <Textarea name="notes" rows={2} />
            </Field>
          )}
          {state?.error && <p className="text-xs text-destructive">{state.error}</p>}
          <div className="flex justify-end">
            <SubmitButton>Guardar cifrado</SubmitButton>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
