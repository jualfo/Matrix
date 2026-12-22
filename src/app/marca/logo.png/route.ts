import { NextResponse } from "next/server";
import sharp from "sharp";
import { jjLogoSvg, type LogoVariant } from "@/lib/mail/logo";

/** Logo «JJ» en PNG para los correos (los clientes de correo no muestran SVG). ?v=light (por defecto) | dark | white. */
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const v = q.get("v");
  const variant: LogoVariant = v === "dark" || v === "white" ? v : q.get("c") ? "dark" : "light";
  const png = await sharp(Buffer.from(jjLogoSvg(variant)), { density: 432 }).resize(144, 144, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer();
  return new NextResponse(new Uint8Array(png), { headers: { "Content-Type": "image/png", "Cache-Control": "public, max-age=3600" } });
}
