import { NextResponse } from "next/server";
import { HaError, haLogbook } from "@/lib/ha/client";
import { casaAllowed } from "../_auth";

/** Registro (logbook): ?entity=light.sala&hours=24 */
export async function GET(req: Request) {
  if (!(await casaAllowed())) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  const u = new URL(req.url);
  const hours = Math.min(24 * 7, Math.max(1, Number(u.searchParams.get("hours")) || 24));
  try {
    const rows = await haLogbook(new Date(Date.now() - hours * 3_600_000), u.searchParams.get("entity") || undefined);
    return NextResponse.json({ rows: rows.reverse().slice(0, 500) }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    return NextResponse.json({ error: e instanceof HaError ? e.message : "Error" }, { status: 502 });
  }
}
