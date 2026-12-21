"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { TwoFactorSetup as ArcTwoFactorSetup } from "@/components/arc/blocks/two-factor-setup/two-factor-setup";
import { beginTotpSetup, checkTotpSetupCode, enableTotpSetup } from "@/lib/actions/two-factor";

type Setup = { secret: string; codes: string[]; account: string };

/** Alta de la verificación en dos pasos con el bloque Pro de Arc: QR real, código de 6 dígitos y códigos de respaldo. */
export function TwoFactorSetup({ done, cancel }: { done: string; cancel?: string }) {
  const router = useRouter();
  const [setup, setSetup] = useState<Setup | { error: string } | null>(null);

  useEffect(() => {
    beginTotpSetup().then(setSetup, () => setSetup({ error: "No se pudo empezar la configuración. Recarga la página." }));
  }, []);

  if (!setup)
    return (
      <div className="flex justify-center py-10 text-muted-foreground">
        <Loader2 className="size-5 animate-spin" aria-label="Preparando" />
      </div>
    );
  if ("error" in setup) return <p className="text-sm text-destructive">{setup.error}</p>;

  return (
    <ArcTwoFactorSetup
      issuer="Matrix"
      account={setup.account}
      secret={setup.secret}
      backupCodes={setup.codes}
      verifyCode={(code) => checkTotpSetupCode(code)}
      onEnable={async () => {
        const r = await enableTotpSetup();
        if ("error" in r) throw new Error(r.error);
      }}
      onCancel={cancel ? () => router.push(cancel) : undefined}
      onDone={() => {
        router.push(done);
        router.refresh();
      }}
    />
  );
}
