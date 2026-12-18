import { NextResponse, type NextRequest } from "next/server";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";

/** Receptor de pruebas: guarda cualquier petición que llegue (método, cabeceras y cuerpo). */
async function capture(req: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const [bin] = await db().select().from(schema.hookBins).where(eq(schema.hookBins.token, token)).limit(1);
  if (!bin) return NextResponse.json({ error: "No encontrado" }, { status: 404 });
  const body = await req.text();
  const headers: Record<string, string> = {};
  req.headers.forEach((v, k) => {
    if (!["cookie", "authorization"].includes(k)) headers[k] = v.slice(0, 1000);
    else headers[k] = "•••";
  });
  await db()
    .insert(schema.hookRequests)
    .values({
      binId: bin.id,
      method: req.method,
      path: req.nextUrl.pathname.slice(0, 500),
      query: req.nextUrl.search.slice(0, 4000) || null,
      headers,
      body: body.slice(0, 1_000_000) || null,
      ip: (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim().slice(0, 64) || null,
    });
  return new NextResponse(bin.responseBody ?? JSON.stringify({ ok: true }), {
    status: bin.responseStatus,
    headers: { "Content-Type": bin.responseBody?.trim().startsWith("{") || !bin.responseBody ? "application/json" : "text/plain" },
  });
}

export { capture as GET, capture as POST, capture as PUT, capture as PATCH, capture as DELETE };
