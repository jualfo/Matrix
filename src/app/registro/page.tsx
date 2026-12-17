import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthFrame } from "@/components/auth-frame";
import { RegisterForm } from "@/components/password-auth";
import { getSession } from "@/lib/auth";
import { env } from "@/lib/env";

export const metadata = { title: "Crear cuenta" };

export default async function RegisterPage() {
  const s = await getSession().catch(() => null);
  if (s?.session.twoFactorVerifiedAt) redirect("/");
  const open = !!env().MATRIX_SETUP_CODE?.trim();
  return (
    <AuthFrame title="Crear cuenta" subtitle="Acceso con correo y contraseña">
      {open ? (
        <RegisterForm />
      ) : (
        <p className="text-sm text-muted-foreground">El registro con correo está cerrado. Entra con Google o GitHub.</p>
      )}
      <p className="mt-4 text-center text-xs text-muted-foreground">
        ¿Ya tienes cuenta?{" "}
        <Link href="/login" className="text-foreground underline-offset-4 hover:underline">
          Entrar
        </Link>
      </p>
    </AuthFrame>
  );
}
