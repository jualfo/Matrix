import { redirect } from "next/navigation";
import { MatrixLogin } from "@/components/auth/matrix-login";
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
  return (
    <MatrixLogin
      hasGoogle={!!(e.GOOGLE_CLIENT_ID && e.GOOGLE_CLIENT_SECRET)}
      hasGithub={!!(e.GITHUB_CLIENT_ID && e.GITHUB_CLIENT_SECRET)}
      canRegister={!!e.MATRIX_SETUP_CODE?.trim()}
      error={error ? (ERRORS[error] ?? "No se pudo iniciar sesión.") : null}
    />
  );
}
