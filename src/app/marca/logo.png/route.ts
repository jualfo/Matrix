import { NextResponse } from "next/server";
import { getBillingSettings } from "@/lib/billing/settings";
import { logoPng, logoSvg } from "@/lib/billing/pdf-assets";

/** Logo público (PNG) para los correos: los clientes de correo no muestran SVG. Blanco por defecto, para la cabecera oscura. */
export async function GET(req: Request) {
  const s = await getBillingSettings();
  const svg = logoSvg(s.logoSvg);
  if (!svg) return new NextResponse("Sin logo", { status: 404 });
  const c = new URL(req.url).searchParams.get("c");
  const color = c && /^[0-9a-f]{6}$/i.test(c) ? `#${c}` : "#ffffff";
  const png = await logoPng(svg, color, 144);
  return new NextResponse(new Uint8Array(png), { headers: { "Content-Type": "image/png", "Cache-Control": "public, max-age=86400" } });
}
