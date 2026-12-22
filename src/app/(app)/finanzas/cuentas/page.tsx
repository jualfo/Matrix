import { desc, inArray } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { accountBalances } from "@/lib/finance/data";
import { formatMoney } from "@/lib/billing/money";
import { archiveAccount } from "@/lib/actions/finance";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { DeleteForm } from "@/components/ui/confirm-delete";
import { AccountForm } from "@/components/finance/account-form";
import { Wallet } from "@/components/finance/wallet";

export const metadata = { title: "Cuentas y tarjetas" };

const KIND = { bank: "Cuenta", credit: "Tarjeta de crédito", debit: "Tarjeta de débito", cash: "Efectivo", wallet: "Billetera digital" } as const;
const SCOPE = { business: "Negocio", personal: "Casa", shared: "Negocio y casa" } as const;

export default async function AccountsPage() {
  const { user } = await requireUser();
  const accounts = await accountBalances();
  const ids = accounts.map((a) => a.id);
  const recent = ids.length
    ? await db().select().from(schema.financeEntries).where(inArray(schema.financeEntries.accountId, ids)).orderBy(desc(schema.financeEntries.date)).limit(200)
    : [];
  return (
    <>
      <PageHeader title="Cuentas y tarjetas" description="Las cuentas, tarjetas y efectivo de la casa y del negocio. El saldo es el de partida más los movimientos que registras con esa cuenta." />
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="grid min-w-0 content-start gap-4">
          {accounts.length > 0 ? (
            <Wallet
              holder={user.name}
              cards={accounts.map((a) => ({
                id: a.id,
                issuer: a.institution ?? KIND[a.kind],
                product: `${a.name} · ${SCOPE[a.scope]}`,
                lastFour: a.last4 ?? "····",
                holder: a.owner ?? user.name,
                tint: a.color,
                kind: a.kind,
                currency: a.currency,
                balance: a.balance,
                balanceLabel: a.kind === "credit" ? `Debes${a.creditLimit ? ` · límite ${formatMoney(a.creditLimit, a.currency)}` : ""}` : "Saldo",
                transactions: recent
                  .filter((e) => e.accountId === a.id)
                  .slice(0, 6)
                  .map((e) => ({ id: e.id, merchant: e.supplierName ?? e.description, detail: `${e.category} · ${e.date.split("-").reverse().join("/")}${e.scope === "personal" ? " · Casa" : ""}`, amount: e.kind === "expense" ? -e.amount : e.amount })),
              }))}
            />
          ) : (
            <p className="rounded-xl border border-dashed border-border p-10 text-center text-sm text-muted-foreground">Añade tu primera cuenta o tarjeta para verlas aquí.</p>
          )}
          {accounts.length > 0 && (
            <Card>
              <CardContent className="divide-y divide-border p-0">
                {accounts.map((a) => (
                  <div key={a.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 text-[13px]">
                    <span className="size-3 shrink-0 rounded-full" style={{ background: a.color }} />
                    <div className="min-w-0 flex-[1_1_12rem]">
                      <p className="font-medium">
                        {a.name}
                        {a.last4 && <span className="ml-1 font-mono text-xs text-muted-foreground">··{a.last4}</span>}
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        {KIND[a.kind]} · {SCOPE[a.scope]}
                        {a.owner ? ` · ${a.owner}` : ""}
                        {a.kind === "credit" && a.dueDay ? ` · paga el ${a.dueDay}` : ""}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className={`font-semibold tabular-nums ${a.kind === "credit" && a.balance > 0 ? "text-destructive" : ""}`}>{formatMoney(a.balance, a.currency)}</p>
                      <p className="text-[11px] text-muted-foreground tabular-nums">Gastado este mes {formatMoney(a.spentMonth, a.currency)}</p>
                    </div>
                    <DeleteForm title={`Archivar ${a.name}`} action={archiveAccount}>
                      <input type="hidden" name="id" value={a.id} />
                      <Button size="sm" variant="ghost" className="text-muted-foreground">
                        Archivar
                      </Button>
                    </DeleteForm>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}
        </div>
        <Card className="h-fit">
          <CardHeader>
            <CardTitle>Nueva cuenta o tarjeta</CardTitle>
          </CardHeader>
          <CardContent>
            <AccountForm />
            <p className="mt-3 text-[11px] text-muted-foreground">Por seguridad solo se guardan los últimos 4 dígitos, nunca el número completo.</p>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
