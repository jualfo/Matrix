import { NextResponse } from "next/server";
import sharp from "sharp";
import { illustrationSvg } from "@/lib/mail/art";

/** Ilustración de cabecera de los correos en PNG (2x). /marca/ilustracion/contrato.png */
export async function GET(_req: Request, { params }: { params: Promise<{ name: string }> }) {
  const svg = illustrationSvg((await params).name.replace(/\.png$/, ""));
  if (!svg) return new NextResponse("No existe", { status: 404 });
  const png = await sharp(Buffer.from(svg), { density: 144 }).png().toBuffer();
  return new NextResponse(new Uint8Array(png), { headers: { "Content-Type": "image/png", "Cache-Control": "public, max-age=604800, immutable" } });
}
