import { after, NextResponse, type NextRequest } from "next/server";
import { safeEqual } from "@/lib/crypto";
import { IG_ID, secrets, verifyToken } from "@/lib/instagram/config";
import { parseWebhook, validSignature } from "@/lib/instagram/flow";
import { processEvents } from "@/lib/instagram/service";

/** Verificación de Meta al guardar la URL del webhook. */
export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams;
  if (q.get("hub.mode") === "subscribe" && safeEqual(q.get("hub.verify_token") ?? "", verifyToken()))
    return new NextResponse(q.get("hub.challenge") ?? "", { headers: { "Content-Type": "text/plain" } });
  return new NextResponse("No autorizado", { status: 403 });
}

/** Avisos de comentarios y mensajes. Solo se aceptan firmados con la clave secreta de la app. */
export async function POST(req: NextRequest) {
  if (Number(req.headers.get("content-length") ?? 0) > 1_000_000) return new NextResponse("Demasiado grande", { status: 413 });
  const raw = Buffer.from(await req.arrayBuffer());
  const { appSecret } = await secrets();
  if (!appSecret || !validSignature(raw, req.headers.get("x-hub-signature-256"), appSecret)) return new NextResponse("Firma no válida", { status: 401 });
  let payload: unknown;
  try {
    payload = JSON.parse(raw.toString("utf8"));
  } catch {
    return new NextResponse("JSON no válido", { status: 400 });
  }
  const events = parseWebhook(payload, IG_ID);
  // Meta espera un 200 rápido: se responde ya y se procesa después.
  if (events.length) after(() => processEvents(events));
  return NextResponse.json({ ok: true });
}
