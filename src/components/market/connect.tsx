"use client";
import { FormError } from "@/components/ui/form-error";
import { useActionState } from "react";
import { ExternalLink } from "lucide-react";
import { connectTwelve, type MarketState } from "@/lib/actions/market";
import { Field, Input } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit";

export function TwelveConnect({ connected }: { connected: boolean }) {
  const [state, action] = useActionState<MarketState, FormData>(connectTwelve, undefined);
  return (
    <div className="grid gap-3">
      {connected && <p className="flex items-center gap-2 text-[13px]"><span className="size-2 rounded-full bg-success" /> Twelve Data conectado.</p>}
      <ol className="grid gap-1 text-xs text-muted-foreground">
        <li>
          1. Crea una cuenta gratis en{" "}
          <a href="https://twelvedata.com/register" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-foreground underline">
            twelvedata.com <ExternalLink className="size-3" />
          </a>{" "}
          (plan Basic, sin tarjeta).
        </li>
        <li>2. En el panel, «API Keys», copia tu llave y pégala aquí. Matrix la guarda cifrada.</li>
        <li>3. El plan gratis da 800 consultas al día: Matrix guarda los precios unos minutos para no gastarlas.</li>
      </ol>
      <form action={action} className="flex flex-wrap items-end gap-3" autoComplete="off">
        <Field label="API key de Twelve Data">
          <Input name="key" type="password" required autoComplete="new-password" className="w-80 font-mono" />
        </Field>
        <SubmitButton>{connected ? "Cambiar" : "Conectar"}</SubmitButton>
      </form>
      <FormError>{state?.error}</FormError>
      {state?.info && <p className="text-xs text-success">{state.info}</p>}
    </div>
  );
}
