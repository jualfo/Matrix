import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { getSession } from "@/lib/auth";
import { can } from "@/lib/auth/permissions";
import { hasRemote, remoteFs, targetFor } from "@/lib/infra/remote-fs";

const TYPES: Record<string, string> = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp", svg: "image/svg+xml", ico: "image/x-icon", avif: "image/avif", pdf: "application/pdf" };

/** Imagen o PDF de la carpeta del proyecto en su servidor: ?path=public/logo.png */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const s = await getSession();
  if (!s?.session.twoFactorVerifiedAt || !can(s.user.role, "infra.manage")) return new NextResponse("No autorizado", { status: 401 });
  const [p] = await db().select().from(schema.projects).where(eq(schema.projects.id, (await params).id)).limit(1);
  if (!p || !hasRemote(p)) return new NextResponse("Sin carpeta", { status: 404 });
  const rel = (new URL(req.url).searchParams.get("path") ?? "").replace(/^\/+/, "");
  const ext = rel.split(".").pop()?.toLowerCase() ?? "";
  const type = TYPES[ext];
  if (!type) return new NextResponse("Tipo no permitido", { status: 415 });
  try {
    const buf = await remoteFs.raw(targetFor(p), rel);
    // SVG se sirve con CSP restrictiva para que no ejecute scripts.
    return new NextResponse(new Uint8Array(buf), { headers: { "Content-Type": type, "Cache-Control": "private, max-age=300", "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; img-src data:", "X-Content-Type-Options": "nosniff" } });
  } catch {
    return new NextResponse("No encontrado", { status: 404 });
  }
}
