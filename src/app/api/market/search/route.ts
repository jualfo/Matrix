import { NextResponse } from "next/server";
import { searchSymbols } from "@/lib/market/data";
import { marketSession } from "../_auth";

export async function GET(req: Request) {
  if (!(await marketSession())) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  return NextResponse.json(await searchSymbols(new URL(req.url).searchParams.get("q") ?? "").catch(() => []));
}
