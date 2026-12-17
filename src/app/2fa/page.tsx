import { redirect } from "next/navigation";
import { AuthFrame } from "@/components/auth-frame";
import { TwoFactorVerify } from "@/components/two-factor-verify";
import { getSession } from "@/lib/auth";

export const metadata = { title: "Verificación" };

export default async function VerifyPage({ searchParams }: { searchParams: Promise<{ next?: string; reauth?: string }> }) {
  const s = await getSession();
  if (!s) redirect("/login");
  if (!s.user.totpEnabled) redirect("/2fa/configurar");
  const { next = "/", reauth } = await searchParams;
  if (s.session.twoFactorVerifiedAt && !reauth) redirect("/");
  return (
    <AuthFrame
      title={reauth ? "Confirma que eres tú" : "Verificación en dos pasos"}
      subtitle={reauth ? "Esta acción es sensible. Escribe tu código." : `Hola ${s.user.name.split(" ")[0]}, escribe el código de tu app.`}
    >
      <TwoFactorVerify next={next} />
      <form action="/api/auth/logout" method="post" className="mt-3 text-center">
        <button className="text-xs text-muted-foreground hover:text-foreground">Entrar con otra cuenta</button>
      </form>
    </AuthFrame>
  );
}
