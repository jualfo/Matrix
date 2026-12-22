"use client";

import { useState, useTransition } from "react";
import { CheckCircle2, Download, Mail } from "lucide-react";
import { acceptContract, requestAcceptCode } from "@/lib/actions/legal-accept";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, Input } from "@/components/ui/input";
import { FormError } from "@/components/ui/form-error";
import { TokenInput } from "@/components/ui/otp";

/** La parte del cliente: pedir el código a su correo, escribirlo, poner su nombre y aceptar. */
export function AcceptPanel({ token, email, signerName, acceptance }: { token: string; email: string; signerName: string; acceptance: string }) {
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState("");
  const [name, setName] = useState(signerName);
  const [agree, setAgree] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  if (done)
    return (
      <div className="grid gap-3 text-center">
        <CheckCircle2 className="mx-auto size-10 text-emerald-600" />
        <h2 className="text-lg font-semibold">Contrato aceptado</h2>
        <p className="text-sm text-[var(--text-secondary)]">Te enviamos una copia a {email} con la constancia de aceptación.</p>
        <Button asChild variant="outline">
          <a href={`/f/${token}/pdf`}>
            <Download className="size-4" /> Descargar mi copia
          </a>
        </Button>
      </div>
    );

  return (
    <div className="grid gap-[var(--space-4)]">
      <div>
        <h2 className="text-base font-semibold">Aceptar el contrato</h2>
        <p className="text-sm text-[var(--text-secondary)]">Para confirmar que eres tú, te enviaremos un código de 6 dígitos a <strong>{email}</strong>.</p>
      </div>
      {!sent ? (
        <Button
          loading={pending}
          onClick={() =>
            start(async () => {
              setError(null);
              const r = await requestAcceptCode(token);
              if (r?.error) setError(r.error);
              else setSent(true);
            })
          }
        >
          <Mail className="size-4" /> Enviarme el código
        </Button>
      ) : (
        <>
          <TokenInput value={code} onChange={setCode} />
          <Field label="Tu nombre completo">
            <Input value={name} autoComplete="name" onChange={(e) => setName(e.target.value)} />
          </Field>
          <Checkbox checked={agree} onChange={(e) => setAgree(e.target.checked)}>
            {acceptance}
          </Checkbox>
          <Button
            loading={pending}
            disabled={code.length !== 6 || !agree || name.trim().length < 3}
            onClick={() =>
              start(async () => {
                setError(null);
                const r = await acceptContract({ token, code, name, agree: true });
                if (r?.error) setError(r.error);
                else if (r?.done) setDone(true);
              })
            }
          >
            <CheckCircle2 className="size-4" /> Acepto el contrato
          </Button>
          <Button
            variant="ghost"
            size="sm"
            disabled={pending}
            onClick={() =>
              start(async () => {
                setError(null);
                const r = await requestAcceptCode(token);
                if (r?.error) setError(r.error);
              })
            }
          >
            Enviar otro código
          </Button>
        </>
      )}
      {error && <FormError>{error}</FormError>}
    </div>
  );
}
