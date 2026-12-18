import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { can } from "@/lib/auth/permissions";
import { invoiceWithLines } from "@/lib/billing/queries";
import { getBillingSettings } from "@/lib/billing/settings";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const s = await getSession();
  if (!s?.session.twoFactorVerifiedAt || !can(s.user.role, "billing.view")) return new NextResponse("No autorizado", { status: 401 });
  const data = await invoiceWithLines((await params).id);
  if (!data?.inv.signedXml) return new NextResponse("Sin XML", { status: 404 });
  const { rnc } = await getBillingSettings();
  return new NextResponse(data.inv.signedXml, {
    headers: { "Content-Type": "application/xml; charset=utf-8", "Content-Disposition": `attachment; filename="${rnc}${data.inv.encf}.xml"` },
  });
}
