import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { can } from "@/lib/auth/permissions";
import { getBillingSettings } from "@/lib/billing/settings";
import { build606, build607 } from "@/lib/finance/data";

/** Descarga los formatos 606/607 de un mes: /api/finanzas/606?mes=2026-11 */
export async function GET(req: Request, { params }: { params: Promise<{ formato: string }> }) {
  const s = await getSession();
  if (!s?.session.twoFactorVerifiedAt || !can(s.user.role, "billing.view")) return new NextResponse("No autorizado", { status: 401 });
  const { formato } = await params;
  const mes = new URL(req.url).searchParams.get("mes") ?? "";
  if (!/^\d{4}-\d{2}$/.test(mes) || !["606", "607"].includes(formato)) return new NextResponse("Parámetros no válidos", { status: 400 });
  const { rnc } = await getBillingSettings();
  const { text } = formato === "606" ? await build606(mes, rnc) : await build607(mes, rnc);
  return new NextResponse(text, {
    headers: { "Content-Type": "text/plain; charset=utf-8", "Content-Disposition": `attachment; filename="DGII_F_${formato}_${rnc.replace(/\D/g, "")}_${mes.replace("-", "")}.TXT"`, "Cache-Control": "private, no-store" },
  });
}
