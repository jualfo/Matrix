import { NextResponse } from "next/server";
import { z } from "zod";
import { MARKET_KINDS } from "@/db/schema";
import { MarketError, getSeries } from "@/lib/market/data";
import { marketSession } from "../_auth";

export async function GET(req: Request) {
  if (!(await marketSession())) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  const u = new URL(req.url).searchParams;
  const p = z.object({ s: z.string().min(1).max(40), k: z.enum(MARKET_KINDS), r: z.enum(["1d", "5d", "1m", "6m", "1y"]).default("1d") }).safeParse(Object.fromEntries(u));
  if (!p.success) return NextResponse.json({ error: "Parámetros no válidos" }, { status: 400 });
  try {
    return NextResponse.json(await getSeries(p.data.s, p.data.k, p.data.r));
  } catch (e) {
    return NextResponse.json({ error: e instanceof MarketError ? e.message : "No se pudo cargar el gráfico" }, { status: 502 });
  }
}
