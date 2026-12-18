import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { recordActivity } from "@/lib/activity";
import { readExport, saveImport } from "@/lib/ai/importer";

export const maxDuration = 300;

/** Importa el historial exportado de claude.ai, ChatGPT o Gemini (Takeout). */
export async function POST(req: Request) {
  const s = await getSession();
  if (!s?.session.twoFactorVerifiedAt) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File) || !file.size) return NextResponse.json({ error: "Elige el archivo de la exportación" }, { status: 400 });
  if (file.size > 500 * 1024 * 1024) return NextResponse.json({ error: "El archivo pasa de 500 MB. Sube solo el conversations.json." }, { status: 413 });
  try {
    const { source, convs } = await readExport(file);
    const r = await saveImport(s.user.id, source, convs);
    const label = { claude_ai: "claude.ai", chatgpt: "ChatGPT", gemini: "Gemini" }[source];
    await recordActivity({ actorId: s.user.id, verb: "ai.imported", entityType: "settings", summary: `Importó ${r.added + r.updated} conversaciones de ${label}` });
    return NextResponse.json({ ok: true, source: label, ...r });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "No se pudo importar" }, { status: 400 });
  }
}
