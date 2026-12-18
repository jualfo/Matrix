import Link from "next/link";
import { and, count, eq, isNull } from "drizzle-orm";
import { ShieldCheck } from "lucide-react";
import { db, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { RegenerateCodes } from "@/components/settings/regenerate-codes";
import { formatDate } from "@/lib/utils";

export const metadata = { title: "Seguridad" };

export default async function SecurityPage() {
  const { user } = await requireUser();
  const d = db();
  const [[codes], accounts] = await Promise.all([
    d.select({ n: count() }).from(schema.backupCodes).where(and(eq(schema.backupCodes.userId, user.id), isNull(schema.backupCodes.usedAt))),
    d.select().from(schema.oauthAccounts).where(eq(schema.oauthAccounts.userId, user.id)),
  ]);
  const remaining = Number(codes.n);
  return (
    <>
      <PageHeader title="Seguridad" />
      <div className="grid gap-4">
        <Card>
          <CardHeader>
            <div>
              <CardTitle className="flex items-center gap-2">
                <ShieldCheck className="size-4 text-success" /> Verificación en dos pasos
              </CardTitle>
              <CardDescription>Obligatoria en Matrix. Se pide al entrar y antes de ver secretos del Vault.</CardDescription>
            </div>
            <Badge tone="success">Activa</Badge>
          </CardHeader>
          <CardContent className="grid gap-4">
            <div className="flex flex-wrap items-center gap-2">
              <Button asChild variant="outline" size="sm">
                <Link href="/2fa/configurar">Cambiar de teléfono / app</Link>
              </Button>
            </div>
            <div className="grid gap-2">
              <p className="text-[13px]">
                Códigos de respaldo: <span className={remaining <= 2 ? "text-destructive" : ""}>{remaining} sin usar</span>
              </p>
              <RegenerateCodes />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <div>
              <CardTitle>Cuentas vinculadas</CardTitle>
              <CardDescription>Con cualquiera de estas puedes entrar. Solo valen los correos autorizados.</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="grid gap-2">
            {(["google", "github"] as const).map((p) => {
              const acc = accounts.find((a) => a.provider === p);
              return (
                <div key={p} className="flex flex-wrap items-center gap-3 rounded-lg border border-border px-3 py-2">
                  <span className="text-[13px] font-medium">{p === "google" ? "Google" : "GitHub"}</span>
                  {acc ? (
                    <span className="text-xs text-muted-foreground">
                      {acc.email} · desde {formatDate(acc.createdAt)}
                    </span>
                  ) : (
                    <span className="text-xs text-muted-foreground">Sin vincular · entra una vez con {p === "google" ? "Google" : "GitHub"} usando tu mismo correo</span>
                  )}
                  {acc && (
                    <Badge tone="success" className="ml-auto">
                      Vinculada
                    </Badge>
                  )}
                </div>
              );
            })}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
