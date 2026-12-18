import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { searchRnc } from "@/lib/dgii/rnc";

/** Autocompletar: /api/dgii/rnc?q=101000000 o ?q=nombre */
export async function GET(req: Request) {
  const s = await getSession();
  if (!s?.session.twoFactorVerifiedAt) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  const q = new URL(req.url).searchParams.get("q") ?? "";
  const rows = await searchRnc(q, 8);
  return NextResponse.json(rows, { headers: { "Cache-Control": "private, max-age=300" } });
}
