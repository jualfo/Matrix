import "server-only";
import { IG_ID, secrets } from "./config";

const GRAPH = "https://graph.facebook.com/v26.0";

async function call(path: string, init?: { body: unknown }): Promise<Record<string, unknown>> {
  const { token } = await secrets();
  if (!token) throw new Error("Falta la variable IG_ACCESS_TOKEN");
  const res = await fetch(`${GRAPH}/${path}`, {
    method: init ? "POST" : "GET",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: init ? JSON.stringify(init.body) : undefined,
    signal: AbortSignal.timeout(10_000),
  });
  const json = (await res.json().catch(() => ({}))) as { error?: { message?: string; code?: number } } & Record<string, unknown>;
  if (!res.ok || json.error) throw new Error(`Instagram respondió ${res.status}: ${json.error?.message ?? "sin detalle"}${json.error?.code ? ` (código ${json.error.code})` : ""}`);
  return json;
}

/** Envía un DM, o la única respuesta privada que Meta permite por comentario. */
export async function sendMessage(to: { id: string } | { comment_id: string }, text: string) {
  const r = await call(`${IG_ID}/messages`, { body: { recipient: to, message: { text } } });
  return { recipientId: typeof r.recipient_id === "string" ? r.recipient_id : null, messageId: typeof r.message_id === "string" ? r.message_id : null };
}

export async function accountName(): Promise<string> {
  const r = await call(`${IG_ID}?fields=username`);
  return String(r.username ?? "");
}
