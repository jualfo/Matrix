import { NextResponse } from "next/server";
import { apiCaller } from "@/lib/dev/api-auth";
import { buildSummary } from "@/lib/dev/summary";

/** Resumen del día. ?formato=texto devuelve solo la frase (útil para Alexa/Home Assistant). */
export async function GET(req: Request) {
  const c = await apiCaller(req);
  if (c instanceof NextResponse) return c;
  const s = await buildSummary(c.userId);
  if (new URL(req.url).searchParams.get("formato") === "texto") return new NextResponse(s.speech, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
  return NextResponse.json(s);
}
