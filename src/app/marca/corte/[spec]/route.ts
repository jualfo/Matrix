import { NextResponse } from "next/server";
import sharp from "sharp";
import { slantSvg } from "@/lib/mail/art";

/** Corte diagonal entre secciones: /marca/corte/eef2f2-ffffff-r.png (color de arriba, de abajo, hacia dónde sube). */
export async function GET(_req: Request, { params }: { params: Promise<{ spec: string }> }) {
  const m = /^([0-9a-f]{6})-([0-9a-f]{6})-(l|r)(?:\.png)?$/i.exec((await params).spec);
  if (!m) return new NextResponse("No existe", { status: 404 });
  const png = await sharp(Buffer.from(slantSvg(`#${m[1]}`, `#${m[2]}`, m[3] as "l" | "r")), { density: 144 }).png().toBuffer();
  return new NextResponse(new Uint8Array(png), { headers: { "Content-Type": "image/png", "Cache-Control": "public, max-age=604800, immutable" } });
}
