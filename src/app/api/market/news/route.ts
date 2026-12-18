import { NextResponse } from "next/server";
import { getNews } from "@/lib/market/data";
import { marketSession } from "../_auth";

export async function GET(req: Request) {
  if (!(await marketSession())) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  const q = (new URL(req.url).searchParams.get("q") ?? "").slice(0, 80);
  if (!q) return NextResponse.json([]);
  return NextResponse.json(await getNews(q).catch(() => []), { headers: { "Cache-Control": "private, max-age=300" } });
}
