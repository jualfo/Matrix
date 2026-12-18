import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { getSession } from "@/lib/auth";
import { can } from "@/lib/auth/permissions";
import { previewKind, readStored } from "@/lib/files/storage";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const s = await getSession();
  if (!s?.session.twoFactorVerifiedAt || !can(s.user.role, "projects.view")) return new NextResponse("No autorizado", { status: 401 });
  const [f] = await db().select().from(schema.files).where(eq(schema.files.id, (await params).id)).limit(1);
  if (!f) return new NextResponse("No encontrado", { status: 404 });
  const data = await readStored(f.storageKey).catch(() => null);
  if (!data) return new NextResponse("El archivo no está en disco", { status: 410 });
  const download = new URL(req.url).searchParams.has("dl");
  const kind = previewKind(f.name, f.mimeType);
  // Solo se muestran en línea tipos seguros; HTML/SVG y demás se descargan siempre.
  const inline = !download && (kind === "image" || kind === "pdf" || kind === "video" || kind === "audio");
  const type = kind === "text" && !download ? "text/plain; charset=utf-8" : f.mimeType;
  return new NextResponse(new Uint8Array(data), {
    headers: {
      "Content-Type": type,
      "Content-Disposition": `${inline || (kind === "text" && !download) ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(f.name)}`,
      "X-Content-Type-Options": "nosniff",
      ...(kind === "pdf" ? {} : { "Content-Security-Policy": "default-src 'none'; img-src 'self'; media-src 'self'; style-src 'unsafe-inline'; sandbox" }),
      "Cache-Control": "private, max-age=300",
    },
  });
}
