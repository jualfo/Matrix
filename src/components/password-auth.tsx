"use client";
import { useActionState } from "react";
import { registerWithPassword, signInWithPassword } from "@/lib/actions/password-auth";
import { Field, Input } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit";

function FieldError({ message }: { message?: string }) {
  return message ? <p className="text-xs text-destructive">{message}</p> : null;
}

export function PasswordLoginForm() {
  const [state, action] = useActionState(signInWithPassword, undefined);
  return (
    <form action={action} className="grid gap-3">
      <Field label="Correo">
        <Input name="email" type="email" autoComplete="username" required />
      </Field>
      <Field label="Contraseña">
        <Input name="password" type="password" autoComplete="current-password" required />
      </Field>
      {state?.error && (
        <p role="alert" className="text-xs text-destructive">
          {state.error}
        </p>
      )}
      <SubmitButton>Entrar</SubmitButton>
    </form>
  );
}

export function RegisterForm() {
  const [state, action] = useActionState(registerWithPassword, undefined);
  const fe = state?.fieldErrors ?? {};
  return (
    <form action={action} className="grid gap-3">
      <Field label="Nombre">
        <Input name="name" autoComplete="name" required />
        <FieldError message={fe.name} />
      </Field>
      <Field label="Correo autorizado">
        <Input name="email" type="email" autoComplete="username" required />
        <FieldError message={fe.email} />
      </Field>
      <Field label="Contraseña" hint="Mínimo 12 caracteres. Una frase larga es lo más fácil de recordar.">
        <Input name="password" type="password" autoComplete="new-password" minLength={12} required />
        <FieldError message={fe.password} />
      </Field>
      <Field label="Repite la contraseña">
        <Input name="confirm" type="password" autoComplete="new-password" required />
        <FieldError message={fe.confirm} />
      </Field>
      <Field label="Código de instalación" hint="Está en el servidor (MATRIX_SETUP_CODE). Evita que otra persona registre tu correo.">
        <Input name="code" autoComplete="off" required className="font-mono" />
        <FieldError message={fe.code} />
      </Field>
      {state?.error && (
        <p role="alert" className="text-xs text-destructive">
          {state.error}
        </p>
      )}
      <SubmitButton>Crear cuenta</SubmitButton>
      <p className="text-center text-[11px] leading-relaxed text-muted-foreground">
        La primera cuenta queda como propietaria. Después configurarás la verificación en dos pasos.
      </p>
    </form>
  );
}
