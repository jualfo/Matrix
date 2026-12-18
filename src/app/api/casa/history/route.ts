import { NextResponse } from "next/server";
import { HaError, haHistory } from "@/lib/ha/client";
import { casaAllowed } from "../_auth";

/** Historial de una o varias entidades: ?entity=a,b&hours=24 */
export async function GET(req: Request) {
  if (!(await casaAllowed())) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  const u = new URL(req.url);
  const ids = (u.searchParams.get("entity") ?? "").split(",").filter(Boolean);
  const hours = Math.min(24 * 30, Math.max(1, Number(u.searchParams.get("hours")) || 24));
  try {
    const raw = await haHistory(ids, new Date(Date.now() - hours * 3_600_000));
    const series = raw.map((rows) => ({
      entity_id: rows[0]?.entity_id ?? "",
      unit: (rows[0]?.attributes?.unit_of_measurement as string | undefined) ?? null,
      name: (rows[0]?.attributes?.friendly_name as string | undefined) ?? rows[0]?.entity_id ?? "",
      points: rows.map((r) => ({ t: Date.parse(r.last_changed), s: r.state })),
    }));
    return NextResponse.json({ series, from: Date.now() - hours * 3_600_000, to: Date.now() }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    return NextResponse.json({ error: e instanceof HaError ? e.message : "Error" }, { status: 502 });
  }
}
