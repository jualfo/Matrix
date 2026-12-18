import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { can } from "@/lib/auth/permissions";
import { invoiceWithLines } from "@/lib/billing/queries";
import { getBillingSettings } from "@/lib/billing/settings";
import { invoicePdf } from "@/lib/billing/pdf";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const s = await getSession();
  if (!s?.session.twoFactorVerifiedAt || !can(s.user.role, "billing.view")) return new NextResponse("No autorizado", { status: 401 });
  const data = await invoiceWithLines((await params).id);
  if (!data?.client) return new NextResponse("No encontrada", { status: 404 });
  const format = new URL(req.url).searchParams.get("formato") === "termica" ? "termica" : "carta";
  const pdf = await invoicePdf(data.inv, data.lines, data.client, await getBillingSettings(), format);
  const name = data.inv.encf ?? `${data.inv.kind === "quote" ? "Cotizacion" : "Factura"}-${data.inv.number}`;
  return new NextResponse(new Uint8Array(pdf), {
    headers: { "Content-Type": "application/pdf", "Content-Disposition": `inline; filename="${name}${format === "termica" ? "-termica" : ""}.pdf"`, "Cache-Control": "private, no-store" },
  });
}
