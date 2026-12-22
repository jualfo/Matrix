import { NextResponse } from "next/server";
import sharp from "sharp";
import { iconSvg } from "@/lib/mail/art";

/** Icono blanco del pie de los correos: /marca/icono/correo.png */
export async function GET(_req: Request, { params }: { params: Promise<{ name: string }> }) {
  const svg = iconSvg((await params).name.replace(/\.png$/, ""));
  if (!svg) return new NextResponse("No existe", { status: 404 });
  const png = await sharp(Buffer.from(svg), { density: 216 }).png().toBuffer();
  return new NextResponse(new Uint8Array(png), { headers: { "Content-Type": "image/png", "Cache-Control": "public, max-age=604800, immutable" } });
}
