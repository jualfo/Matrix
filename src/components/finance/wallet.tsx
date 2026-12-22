"use client";
import { WalletStack, type WalletStackCard } from "@/components/arc/wallet-stack/wallet-stack";

type Card = Omit<WalletStackCard, "variant" | "network"> & { kind: "bank" | "credit" | "debit" | "cash" | "wallet"; currency: "DOP" | "USD" };

/** Las cuentas como tarjetas reales (Wallet stack de Arc). Cada moneda va en su propia pila. */
export function Wallet({ cards }: { cards: Card[]; holder: string }) {
  const groups = (["DOP", "USD"] as const).map((c) => [c, cards.filter((x) => x.currency === c)] as const).filter(([, l]) => l.length);
  return (
    <div className="grid gap-6 md:grid-cols-[repeat(auto-fit,minmax(20rem,1fr))]">
      {groups.map(([cur, list]) => (
        <WalletStack
          key={cur}
          label={cur === "DOP" ? "Pesos" : "Dólares"}
          currency={cur}
          locale="es-DO"
          cards={list.map(({ kind, currency: _c, ...c }) => ({
            ...c,
            variant: kind === "credit" ? "black" : kind === "cash" ? "glass" : "color",
            network: kind === "cash" || kind === "bank" ? null : undefined,
          }))}
        />
      ))}
    </div>
  );
}
