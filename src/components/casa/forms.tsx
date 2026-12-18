"use client";
import { useActionState, useState } from "react";
import { ExternalLink } from "lucide-react";
import { alexaSpeak, connectHa, disconnectHa, haCall, type HaState } from "@/lib/actions/ha";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit";
import { Button } from "@/components/ui/button";

export function HaConnectForm({ connected, url }: { connected: boolean; url: string | null }) {
  const [state, action] = useActionState<HaState, FormData>(connectHa, undefined);
  return (
    <div className="grid gap-4">
      {connected && (
        <div className="flex flex-wrap items-center gap-3 text-[13px]">
          <span className="size-2 rounded-full bg-success" /> Conectado a <code className="font-mono text-xs">{url}</code>
          <form action={disconnectHa} className="ml-auto">
            <Button size="sm" variant="ghost" className="text-muted-foreground">
              Desconectar
            </Button>
          </form>
        </div>
      )}
      <ol className="grid gap-1 text-xs text-muted-foreground">
        <li>
          1. Abre tu Home Assistant
          {(
            <a href={`${url ?? "https://home.famjimenez.tech"}/profile/security`} target="_blank" rel="noreferrer" className="ml-1 inline-flex items-center gap-1 text-foreground underline">
              › Perfil › Seguridad <ExternalLink className="size-3" />
            </a>
          )}
          .
        </li>
        <li>2. En «Tokens de acceso de larga duración» pulsa «Crear token», llámalo «Matrix» y cópialo (solo se muestra una vez).</li>
        <li>3. Pégalo aquí. Matrix lo guarda cifrado y nunca lo envía al navegador.</li>
      </ol>
      <form action={action} className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end" autoComplete="off">
        <Field label="Dirección de Home Assistant">
          <Input name="url" defaultValue={url ?? "https://home.famjimenez.tech"} required />
        </Field>
        <Field label="Token de larga duración">
          <Input name="token" type="password" required autoComplete="new-password" className="font-mono" />
        </Field>
        <SubmitButton>{connected ? "Cambiar" : "Conectar"}</SubmitButton>
      </form>
      {state?.error && <p className="text-xs text-destructive">{state.error}</p>}
      {state?.info && <p className="text-xs text-success">{state.info}</p>}
    </div>
  );
}

export function AlexaForm({ speakers, echos }: { speakers: { service: string; label: string }[]; echos: { id: string; name: string }[] }) {
  const [state, action] = useActionState<HaState, FormData>(alexaSpeak, undefined);
  const [mode, setMode] = useState<"tts" | "announce" | "command">(speakers.length ? "tts" : "command");
  const targets = mode === "command" ? echos.map((e) => ({ value: e.id, label: e.name })) : speakers.map((s) => ({ value: s.service, label: s.label }));
  return (
    <form action={action} className="grid gap-3">
      <div className="flex flex-wrap gap-1 text-xs">
        {(
          [
            ["tts", "Que diga algo"],
            ["announce", "Anuncio (con sonido)"],
            ["command", "Darle una orden"],
          ] as const
        ).map(([k, l]) => (
          <label key={k} className={`cursor-pointer rounded-full border px-3 py-1 ${mode === k ? "border-primary bg-primary/10" : "border-border text-muted-foreground"}`}>
            <input type="radio" name="mode" value={k} checked={mode === k} onChange={() => setMode(k)} className="sr-only" />
            {l}
          </label>
        ))}
      </div>
      <Field label="Alexa">
        <Select name="target" key={mode}>
          {targets.map((t) => (
            <option key={t.value} value={t.value}>
              {t.label}
            </option>
          ))}
        </Select>
      </Field>
      <Field label={mode === "command" ? "Orden (como se la dirías a Alexa)" : "Mensaje"}>
        <Textarea name="message" rows={2} required placeholder={mode === "command" ? "enciende la tele de la habitación" : "La comida está lista"} />
      </Field>
      {!targets.length && <p className="text-xs text-muted-foreground">No encuentro dispositivos de Alexa Media Player en tu Home Assistant.</p>}
      {state?.error && <p className="text-xs text-destructive">{state.error}</p>}
      {state?.info && <p className="text-xs text-success">{state.info}</p>}
      <div className="flex justify-end">
        <SubmitButton disabled={!targets.length}>Enviar a Alexa</SubmitButton>
      </div>
    </form>
  );
}

export function RunButton({ domain, service, entity, label, variant = "outline" }: { domain: string; service: string; entity: string; label: string; variant?: "outline" | "ghost" }) {
  const [state, action] = useActionState<HaState, FormData>(async () => haCall(domain, service, { entity_id: entity }), undefined);
  return (
    <form action={action} className="flex items-center gap-2">
      <SubmitButton size="sm" variant={variant}>
        {label}
      </SubmitButton>
      {state?.ok && <span className="text-xs text-success">Hecho</span>}
      {state?.error && <span className="text-xs text-destructive">{state.error}</span>}
    </form>
  );
}
