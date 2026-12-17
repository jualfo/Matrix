import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthFrame } from "@/components/auth-frame";
import { PasswordLoginForm } from "@/components/password-auth";
import { getSession } from "@/lib/auth";
import { env } from "@/lib/env";

export const metadata = { title: "Entrar" };

const ERRORS: Record<string, string> = {
  not_allowed: "Ese correo no tiene acceso a Matrix.",
  unverified: "El proveedor no confirmó tu correo. Verifícalo y vuelve a intentarlo.",
  state: "La solicitud de acceso caducó. Inténtalo de nuevo.",
  provider: "No se pudo completar el acceso con el proveedor.",
  provider_off: "Ese método de acceso no está configurado todavía.",
};

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const s = await getSession().catch(() => null);
  if (s?.session.twoFactorVerifiedAt) redirect("/");
  const { error } = await searchParams;
  const e = env();
  const hasGoogle = !!(e.GOOGLE_CLIENT_ID && e.GOOGLE_CLIENT_SECRET);
  const hasGithub = !!(e.GITHUB_CLIENT_ID && e.GITHUB_CLIENT_SECRET);
  const canRegister = !!e.MATRIX_SETUP_CODE?.trim();

  const btn =
    "flex h-10 w-full items-center justify-center gap-2.5 rounded-md border border-border bg-background text-sm font-medium transition-colors hover:bg-accent aria-disabled:pointer-events-none aria-disabled:opacity-50";

  return (
    <AuthFrame title="Entrar a Matrix" subtitle="Tu centro de control">
      <div className="grid gap-2.5">
        {error && (
          <p role="alert" className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
            {ERRORS[error] ?? "No se pudo iniciar sesión."}
          </p>
        )}
        <PasswordLoginForm />
        {(hasGoogle || hasGithub) && (
          <div className="flex items-center gap-3 py-1 text-[11px] text-muted-foreground">
            <span className="h-px flex-1 bg-border" />o<span className="h-px flex-1 bg-border" />
          </div>
        )}
        {hasGoogle && (
        <a href="/api/auth/google" className={btn}>
          <svg viewBox="0 0 24 24" className="size-4" aria-hidden>
            <path fill="#EA4335" d="M12 10.2v3.9h5.5c-.2 1.3-1.6 3.9-5.5 3.9-3.3 0-6-2.7-6-6.1s2.7-6.1 6-6.1c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.8 3.3 14.6 2.3 12 2.3 6.6 2.3 2.3 6.6 2.3 12s4.3 9.7 9.7 9.7c5.6 0 9.3-3.9 9.3-9.5 0-.6-.1-1.1-.2-1.6H12z" />
          </svg>
          Continuar con Google
        </a>
        )}
        {hasGithub && (
        <a href="/api/auth/github" className={btn}>
          <svg viewBox="0 0 24 24" className="size-4 fill-current" aria-hidden>
            <path d="M12 .5C5.7.5.5 5.7.5 12c0 5.1 3.3 9.4 7.9 10.9.6.1.8-.3.8-.6v-2c-3.2.7-3.9-1.5-3.9-1.5-.5-1.3-1.3-1.7-1.3-1.7-1-.7.1-.7.1-.7 1.2.1 1.8 1.2 1.8 1.2 1 1.8 2.8 1.3 3.5 1 .1-.8.4-1.3.7-1.6-2.6-.3-5.3-1.3-5.3-5.7 0-1.3.5-2.3 1.2-3.1-.1-.3-.5-1.5.1-3.2 0 0 1-.3 3.3 1.2a11.5 11.5 0 0 1 6 0C17.3 4.7 18.3 5 18.3 5c.7 1.7.3 2.9.1 3.2.8.8 1.2 1.8 1.2 3.1 0 4.4-2.7 5.4-5.3 5.7.4.4.8 1.1.8 2.2v3.3c0 .3.2.7.8.6A11.5 11.5 0 0 0 23.5 12C23.5 5.7 18.3.5 12 .5z" />
          </svg>
          Continuar con GitHub
        </a>
        )}
        {canRegister && (
          <p className="text-center text-xs text-muted-foreground">
            ¿Primera vez?{" "}
            <Link href="/registro" className="text-foreground underline-offset-4 hover:underline">
              Crear cuenta con correo
            </Link>
          </p>
        )}
        <p className="pt-2 text-center text-[11px] leading-relaxed text-muted-foreground">
          Solo cuentas autorizadas. Después pediremos tu código de verificación en dos pasos.
        </p>
      </div>
    </AuthFrame>
  );
}
