"use client";
import { WalletStack, type WalletStackCard } from "@/components/arc/wallet-stack/wallet-stack";

type Card = Omit<WalletStackCard, "variant" | "network"> & { kind: "bank" | "credit" | "debit" | "cash" | "wallet"; currency: "DOP" | "USD" };

/** Las cuentas como tarjetas reales (Wallet stack de Arc). Cada moneda va en su propia pila. */
export function Wallet({ cards }: { cards: Card[]; holder: string }) {
  const groups = (["DOP", "USD"] as const).map((c) => [c, cards.filter((x) => x.currency === c)] as const).filter(([, l]) => l.length);
  return (
    <div className="grid justify-items-center gap-6 md:grid-cols-[repeat(auto-fit,minmax(20rem,1fr))] md:justify-items-start">
      {groups.map(([cur, list]) => (
        <WalletStack
          key={cur}
          label={cur === "DOP" ? "Pesos" : "Dólares"}
          currency={cur}
          locale="es-DO"
          cards={list.map((c) => ({
            id: c.id,
            issuer: c.issuer,
            product: c.product,
            lastFour: c.lastFour,
            holder: c.holder,
            tint: c.tint,
            balance: c.balance,
            balanceLabel: c.balanceLabel,
            transactions: c.transactions,
            variant: c.kind === "credit" ? "black" : c.kind === "cash" ? "glass" : "color",
            network: c.kind === "cash" || c.kind === "bank" ? null : undefined,
          }))}
        />
      ))}
    </div>
  );
}
