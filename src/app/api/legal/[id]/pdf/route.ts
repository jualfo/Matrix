import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { getSession } from "@/lib/auth";
import { can } from "@/lib/auth/permissions";
import { getBillingSettings } from "@/lib/billing/settings";
import { readLegalFile } from "@/lib/legal/documents";
import { contractPdf, legalNumber } from "@/lib/legal/pdf";

/** PDF de un documento legal: el aceptado (final), el enviado, o una vista previa del borrador. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const s = await getSession();
  if (!s?.session.twoFactorVerifiedAt || !can(s.user.role, "legal.view")) return new NextResponse("No autorizado", { status: 401 });
  const [doc] = await db().select().from(schema.legalDocuments).where(eq(schema.legalDocuments.id, (await params).id)).limit(1);
  if (!doc) return new NextResponse("No encontrado", { status: 404 });
  const v = new URL(req.url).searchParams.get("v");
  let pdf: Buffer;
  let suffix = "";
  if ((v === "final" || !v) && doc.signedPdfKey) {
    pdf = await readLegalFile(doc.signedPdfKey);
    suffix = "-aceptado";
  } else if ((v === "enviado" || !v) && doc.pdfKey && doc.status !== "draft") {
    pdf = await readLegalFile(doc.pdfKey);
    suffix = "-enviado";
  } else {
    pdf = await contractPdf({ number: doc.number, title: doc.title, body: doc.body, settings: await getBillingSettings(), draft: doc.status === "draft" });
    suffix = doc.status === "draft" ? "-borrador" : "";
  }
  const name = `${legalNumber(doc.number)}${suffix}`;
  return new NextResponse(new Uint8Array(pdf), {
    headers: { "Content-Type": "application/pdf", "Content-Disposition": `${new URL(req.url).searchParams.get("descargar") ? "attachment" : "inline"}; filename="${name}.pdf"`, "Cache-Control": "private, no-store" },
  });
}
