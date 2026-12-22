import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { sha256Hex } from "@/lib/crypto";
import { readLegalFile } from "@/lib/legal/documents";
import { legalNumber } from "@/lib/legal/pdf";

/** PDF para el cliente: el enviado mientras el enlace vive; el aceptado (con la constancia) después. */
export async function GET(_req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!/^[\w-]{20,64}$/.test(token)) return new NextResponse("No encontrado", { status: 404 });
  const d = db();
  const [sig] = await d.select().from(schema.legalSignatures).where(eq(schema.legalSignatures.tokenHash, sha256Hex(token))).limit(1);
  const [doc] = sig ? await d.select().from(schema.legalDocuments).where(eq(schema.legalDocuments.id, sig.documentId)).limit(1) : [];
  if (!sig || !doc || doc.status === "void" || sig.revokedAt) return new NextResponse("Este enlace ya no es válido.", { status: 410 });
  // Tras aceptar, el cliente puede bajar su copia 30 días más con el mismo enlace.
  const final = !!(sig.signedAt && doc.signedPdfKey);
  const alive = final ? Date.now() - sig.signedAt!.getTime() < 30 * 86_400_000 : sig.expiresAt.getTime() > Date.now();
  if (!alive) return new NextResponse("Este enlace venció.", { status: 410 });
  const key = final ? doc.signedPdfKey! : doc.pdfKey;
  if (!key) return new NextResponse("No encontrado", { status: 404 });
  const pdf = await readLegalFile(key);
  return new NextResponse(new Uint8Array(pdf), {
    headers: { "Content-Type": "application/pdf", "Content-Disposition": `inline; filename="${legalNumber(doc.number)}${final ? "-aceptado" : ""}.pdf"`, "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex" },
  });
}
