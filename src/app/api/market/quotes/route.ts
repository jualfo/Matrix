import { NextResponse } from "next/server";
import { z } from "zod";
import { MARKET_KINDS } from "@/db/schema";
import { getQuotes } from "@/lib/market/data";
import { marketSession } from "../_auth";

/** ?q=stock:AAPL,crypto:BTC,forex:USD/DOP */
export async function GET(req: Request) {
  if (!(await marketSession())) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  const raw = (new URL(req.url).searchParams.get("q") ?? "").split(",").filter(Boolean).slice(0, 40);
  const items = raw
    .map((x) => {
      const [kind, ...rest] = x.split(":");
      const k = z.enum(MARKET_KINDS).safeParse(kind);
      return k.success ? { kind: k.data, symbol: rest.join(":") } : null;
    })
    .filter((x): x is { kind: (typeof MARKET_KINDS)[number]; symbol: string } => !!x && !!x.symbol);
  return NextResponse.json(await getQuotes(items), { headers: { "Cache-Control": "no-store" } });
}
