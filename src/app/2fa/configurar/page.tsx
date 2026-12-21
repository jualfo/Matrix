import { redirect } from "next/navigation";
import { AuthFrame } from "@/components/auth-frame";
import { TwoFactorSetup } from "@/components/two-factor-setup";
import { getSession } from "@/lib/auth";

export const metadata = { title: "Configurar verificación en dos pasos" };

export default async function SetupPage() {
  const s = await getSession();
  if (!s) redirect("/login");
  // Si ya tiene 2FA y no ha verificado en esta sesión, primero debe verificar.
  if (s.user.totpEnabled && !s.session.twoFactorVerifiedAt) redirect("/2fa");
  return (
    <AuthFrame bare title="Protege tu cuenta" subtitle="La verificación en dos pasos es obligatoria en Matrix">
      <TwoFactorSetup done={s.user.totpEnabled ? "/ajustes?seccion=seguridad" : "/"} cancel={s.user.totpEnabled ? "/ajustes?seccion=seguridad" : undefined} />
    </AuthFrame>
  );
}
