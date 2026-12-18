import "server-only";
import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { and, eq, inArray } from "drizzle-orm";
import { db, schema } from "@/db";
import { newId } from "@/lib/crypto";

const run = promisify(execFile);
type Source = "claude_ai" | "chatgpt" | "gemini";
type Msg = { role: "user" | "assistant"; content: string; at: Date };
export type ImportedConv = { externalId: string; title: string; createdAt: Date; updatedAt: Date; messages: Msg[]; model?: string | null };

const date = (v: unknown) => {
  if (typeof v === "number") return new Date(v < 1e12 ? v * 1000 : v);
  const d = new Date(String(v ?? ""));
  return Number.isNaN(d.getTime()) ? new Date() : d;
};
const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

/** claude.ai › Ajustes › Privacidad › Exportar datos → conversations.json */
export function parseClaude(json: unknown): ImportedConv[] {
  if (!Array.isArray(json)) return [];
  return json
    .map((c: Record<string, unknown>) => {
      const msgs = ((c.chat_messages as Record<string, unknown>[]) ?? [])
        .map((m) => {
          const parts = Array.isArray(m.content) ? (m.content as { type?: string; text?: string }[]).filter((p) => p.type === "text" && p.text).map((p) => p.text) : [];
          const text = String(m.text || parts.join("\n\n") || "").trim();
          return text ? { role: m.sender === "human" ? "user" : "assistant", content: text, at: date(m.created_at) } : null;
        })
        .filter((m): m is Msg => !!m);
      return {
        externalId: `claude:${c.uuid}`,
        title: clip(String(c.name || msgs[0]?.content || "Conversación de Claude"), 200),
        createdAt: date(c.created_at),
        updatedAt: date(c.updated_at),
        messages: msgs,
      };
    })
    .filter((c) => c.messages.length);
}

/** ChatGPT › Ajustes › Controles de datos › Exportar → conversations.json (árbol de mensajes). */
export function parseChatGpt(json: unknown): ImportedConv[] {
  if (!Array.isArray(json)) return [];
  type Node = { parent?: string | null; message?: { author?: { role?: string }; create_time?: number; content?: { content_type?: string; parts?: unknown[] }; metadata?: { model_slug?: string; is_visually_hidden_from_conversation?: boolean } } | null };
  return json
    .map((c: { id?: string; conversation_id?: string; title?: string; create_time?: number; update_time?: number; current_node?: string; mapping?: Record<string, Node> }) => {
      const map = c.mapping ?? {};
      const chain: Node[] = [];
      let cur: string | null | undefined = c.current_node;
      const seen = new Set<string>();
      while (cur && map[cur] && !seen.has(cur)) {
        seen.add(cur);
        chain.push(map[cur]);
        cur = map[cur].parent;
      }
      let model: string | null = null;
      const msgs = chain
        .reverse()
        .map((n) => {
          const m = n.message;
          const role = m?.author?.role;
          if (!m || (role !== "user" && role !== "assistant") || m.metadata?.is_visually_hidden_from_conversation) return null;
          if (m.content?.content_type && !["text", "multimodal_text"].includes(m.content.content_type)) return null;
          const text = (m.content?.parts ?? [])
            .map((p) => (typeof p === "string" ? p : ""))
            .join("\n")
            .trim();
          if (role === "assistant" && m.metadata?.model_slug) model = m.metadata.model_slug;
          return text ? { role, content: text, at: date(m.create_time ?? c.create_time) } : null;
        })
        .filter((m): m is Msg => !!m);
      return { externalId: `chatgpt:${c.conversation_id ?? c.id}`, title: clip(c.title || msgs[0]?.content || "Conversación de ChatGPT", 200), createdAt: date(c.create_time), updatedAt: date(c.update_time ?? c.create_time), messages: msgs, model };
    })
    .filter((c) => c.messages.length);
}

const stripHtml = (h: string) =>
  h
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li|h\d)>/gi, "\n")
    .replace(/<li>/gi, "• ")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

/**
 * Google Takeout › Mi actividad › Gemini Apps → MyActivity.json.
 * Google no agrupa por conversación: se agrupan las preguntas del mismo día.
 */
export function parseGemini(json: unknown): ImportedConv[] {
  if (!Array.isArray(json)) return [];
  const days = new Map<string, Msg[]>();
  for (const e of json as { title?: string; time?: string; safeHtmlItem?: { html?: string }[] }[]) {
    if (!e.title || !e.time) continue;
    const prompt = e.title.replace(/^(Prompted|Has preguntado|Preguntaste|Pediste)\s*/i, "").trim();
    if (!prompt || /^(Used|Usaste|Gave feedback|Diste)/i.test(e.title)) continue;
    const at = date(e.time);
    const day = at.toLocaleDateString("en-CA", { timeZone: "America/Santo_Domingo" });
    const answer = stripHtml((e.safeHtmlItem ?? []).map((x) => x.html ?? "").join("\n"));
    const list = days.get(day) ?? [];
    list.push({ role: "user", content: prompt, at }, ...(answer ? [{ role: "assistant" as const, content: answer, at: new Date(at.getTime() + 1000) }] : []));
    days.set(day, list);
  }
  return [...days.entries()].map(([day, msgs]) => {
    msgs.sort((a, b) => a.at.getTime() - b.at.getTime());
    return { externalId: `gemini:${day}`, title: clip(`Gemini · ${day} · ${msgs[0].content}`, 200), createdAt: msgs[0].at, updatedAt: msgs.at(-1)!.at, messages: msgs };
  });
}

const PROVIDER: Record<Source, "claude" | "codex" | "gemini"> = { claude_ai: "claude", chatgpt: "codex", gemini: "gemini" };

/** Lee el archivo subido (zip de la exportación o el JSON directamente) y detecta de qué servicio es. */
export async function readExport(file: File): Promise<{ source: Source; convs: ImportedConv[] }> {
  const buf = Buffer.from(await file.arrayBuffer());
  let candidates: { name: string; text: string }[] = [];
  if (buf.subarray(0, 2).toString() === "PK") {
    const dir = await mkdtemp(path.join(tmpdir(), "ia-import-"));
    try {
      const zip = path.join(dir, "export.zip");
      await writeFile(zip, buf);
      const { stdout } = await run("unzip", ["-Z1", zip], { maxBuffer: 20 * 1024 * 1024 });
      const wanted = stdout.split("\n").filter((n) => /(^|\/)conversations\.json$/i.test(n) || /Gemini[^/]*\/MyActivity\.json$/i.test(n) || /Gemini[^/]*\/Mi ?actividad\.json$/i.test(n));
      for (const n of wanted.slice(0, 3)) {
        await run("unzip", ["-o", "-q", zip, n, "-d", dir], { maxBuffer: 1024 * 1024 });
        candidates.push({ name: n, text: await readFile(path.join(dir, n), "utf8") });
      }
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  } else candidates = [{ name: file.name, text: buf.toString("utf8") }];
  for (const c of candidates) {
    let json: unknown;
    try {
      json = JSON.parse(c.text);
    } catch {
      continue;
    }
    const first = Array.isArray(json) ? (json[0] as Record<string, unknown> | undefined) : undefined;
    if (first && "chat_messages" in first) return { source: "claude_ai", convs: parseClaude(json) };
    if (first && "mapping" in first) return { source: "chatgpt", convs: parseChatGpt(json) };
    if (first && "header" in first && "time" in first) return { source: "gemini", convs: parseGemini(json) };
  }
  throw new Error("No reconozco el archivo. Sube el .zip de la exportación de claude.ai, de ChatGPT o de Google Takeout (Gemini), o su conversations.json / MyActivity.json.");
}

/** Guarda las conversaciones; las que ya estaban (mismo id externo) se reemplazan con la versión nueva. */
export async function saveImport(userId: string, source: Source, convs: ImportedConv[]) {
  const d = db();
  let added = 0;
  let updated = 0;
  for (let i = 0; i < convs.length; i += 100) {
    const chunk = convs.slice(i, i + 100);
    const existing = await d
      .select({ id: schema.aiConversations.id, externalId: schema.aiConversations.externalId })
      .from(schema.aiConversations)
      .where(and(eq(schema.aiConversations.userId, userId), inArray(schema.aiConversations.externalId, chunk.map((c) => c.externalId))));
    const byExt = new Map(existing.map((e) => [e.externalId, e.id]));
    for (const c of chunk) {
      let id = byExt.get(c.externalId);
      if (id) {
        await d.delete(schema.aiMessages).where(eq(schema.aiMessages.conversationId, id));
        await d.update(schema.aiConversations).set({ title: c.title, updatedAt: c.updatedAt }).where(eq(schema.aiConversations.id, id));
        updated++;
      } else {
        id = newId();
        await d.insert(schema.aiConversations).values({ id, userId, title: c.title, provider: PROVIDER[source], model: c.model ?? null, useContext: false, source, externalId: c.externalId, createdAt: c.createdAt, updatedAt: c.updatedAt });
        added++;
      }
      const rows = c.messages.map((m) => ({ id: newId(), conversationId: id!, role: m.role, content: m.content.slice(0, 4_000_000), provider: m.role === "assistant" ? PROVIDER[source] : null, createdAt: m.at }));
      for (let j = 0; j < rows.length; j += 200) await d.insert(schema.aiMessages).values(rows.slice(j, j + 200));
    }
  }
  return { added, updated, messages: convs.reduce((n, c) => n + c.messages.length, 0) };
}
