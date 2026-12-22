import "server-only";
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import type { AiProvider } from "@/db/schema";

/**
 * IA 360 con las SUSCRIPCIONES del usuario (Claude Pro/Max, ChatGPT Plus/Pro, cuenta de Google):
 * Matrix ejecuta en el servidor las CLIs oficiales (Claude Code, Codex, Gemini CLI) con la sesión
 * que el usuario abrió una vez. No usa API keys ni créditos de API.
 *
 * Seguridad: las CLIs corren como el usuario de sistema sin privilegios AI_RUN_USER (matrixai),
 * en una carpeta vacía y sin herramientas (no pueden ejecutar comandos ni leer el servidor).
 */

const CLI_DIR = process.env.AI_CLI_DIR ?? "/opt/matrix-ai/node_modules/.bin";
const RUN_USER = process.env.AI_RUN_USER ?? "matrixai";
const TIMEOUT_MS = 5 * 60 * 1000;

export const PROVIDERS: Record<AiProvider, { label: string; plan: string; models: { id: string; label: string }[]; color: string }> = {
  claude: {
    label: "Claude",
    plan: "Claude Pro / Max",
    color: "#d97757",
    models: [
      { id: "", label: "Predeterminado" },
      { id: "sonnet", label: "Sonnet" },
      { id: "opus", label: "Opus" },
      { id: "haiku", label: "Haiku" },
    ],
  },
  codex: {
    label: "ChatGPT",
    plan: "ChatGPT Plus / Pro",
    color: "#10a37f",
    models: [{ id: "", label: "Predeterminado" }],
  },
  gemini: {
    label: "Gemini",
    plan: "Cuenta de Google",
    color: "#4f8ef7",
    models: [
      { id: "", label: "Predeterminado" },
      { id: "gemini-2.5-pro", label: "2.5 Pro" },
      { id: "gemini-2.5-flash", label: "2.5 Flash" },
    ],
  },
};

type RunUser = { uid: number; gid: number; home: string } | null;

function runUser(): RunUser {
  if (process.getuid?.() !== 0) return null; // en desarrollo corre como el usuario actual
  try {
    const line = fs
      .readFileSync("/etc/passwd", "utf8")
      .split("\n")
      .find((l) => l.startsWith(`${RUN_USER}:`));
    if (!line) return null;
    const [, , uid, gid, , home] = line.split(":");
    return { uid: Number(uid), gid: Number(gid), home };
  } catch {
    return null;
  }
}

/** ¿Está la cuenta conectada (sesión de la CLI guardada)? */
export function providerStatus(p: AiProvider): { installed: boolean; connected: boolean; home: string } {
  const u = runUser();
  const home = u?.home ?? process.env.HOME ?? "/root";
  const bin = { claude: "claude", codex: "codex", gemini: "gemini" }[p];
  const installed = fs.existsSync(path.join(CLI_DIR, bin));
  const creds = {
    claude: [".claude/.credentials.json", ".claude.json"],
    codex: [".codex/auth.json"],
    gemini: [".gemini/oauth_creds.json", ".gemini/google_accounts.json"],
  }[p];
  // Gemini deja google_accounts.json aunque se cierre la sesión: cuenta solo si hay credenciales de Google.
  if (p === "gemini") {
    let ok = false;
    try {
      ok = fs.statSync(path.join(home, ".gemini/oauth_creds.json")).size > 20;
    } catch {}
    return { installed, connected: ok, home };
  }
  const connected = creds.some((c) => {
    try {
      const st = fs.statSync(path.join(home, c));
      return st.size > 20 && (p !== "claude" || c.includes("credentials") || fs.readFileSync(path.join(home, c), "utf8").includes("oauthAccount"));
    } catch {
      return false;
    }
  });
  return { installed, connected, home };
}

export type RunEvent =
  | { type: "delta"; text: string }
  | { type: "done"; text: string; usage: { inputTokens?: number; outputTokens?: number; costUsd?: number; durationMs: number }; model?: string }
  | { type: "error"; message: string }
  /** Fases del trabajo, para mostrar el proceso: la CLI arrancó, está razonando (con su texto si lo da) o ya escribe. */
  | { type: "phase"; phase: "started" | "thinking" | "writing"; text?: string; model?: string };

/** Ejecuta un turno y va emitiendo el texto a medida que llega. */
/** Imagen o PDF que acompaña a la pregunta (solo Claude: va dentro del mensaje, sin dar herramientas a la CLI). */
export type AiAttachment = { mediaType: string; data: Buffer };

export async function* runAi(provider: AiProvider, opts: { prompt: string; system: string; model?: string | null; signal?: AbortSignal; attachments?: AiAttachment[] }): AsyncGenerator<RunEvent> {
  const u = runUser();
  const home = u?.home ?? process.env.HOME ?? "/root";
  const cwd = path.join(home, "workspace");
  try {
    fs.mkdirSync(cwd, { recursive: true });
    if (u) fs.chownSync(cwd, u.uid, u.gid);
  } catch {}

  const model = opts.model || undefined;
  let cmd: string;
  let args: string[];
  let stdin: string;
  if (provider === "claude") {
    cmd = path.join(CLI_DIR, "claude");
    args = ["-p", "--output-format", "stream-json", "--verbose", "--include-partial-messages", "--tools", "", "--no-session-persistence", "--system-prompt", opts.system];
    if (model) args.push("--model", model);
    stdin = opts.prompt;
    if (opts.attachments?.length) {
      // Mensaje en stream-json con los archivos como bloques de imagen o documento.
      args.push("--input-format", "stream-json");
      const blocks = opts.attachments.map((a) =>
        a.mediaType === "application/pdf"
          ? { type: "document", source: { type: "base64", media_type: "application/pdf", data: a.data.toString("base64") } }
          : { type: "image", source: { type: "base64", media_type: a.mediaType, data: a.data.toString("base64") } },
      );
      stdin = `${JSON.stringify({ type: "user", message: { role: "user", content: [...blocks, { type: "text", text: opts.prompt }] } })}\n`;
    }
  } else if (opts.attachments?.length) {
    yield { type: "error", message: "Leer imágenes y PDFs necesita Claude conectado en IA 360 › Conexiones." };
    return;
  } else if (provider === "codex") {
    cmd = path.join(CLI_DIR, "codex");
    args = ["exec", "--json", "--skip-git-repo-check", "--ephemeral", "-s", "read-only"];
    if (model) args.push("-m", model);
    args.push("-");
    stdin = `${opts.system}\n\n---\n\n${opts.prompt}`;
  } else {
    cmd = path.join(CLI_DIR, "gemini");
    args = ["-o", "stream-json", "--approval-mode", "plan", "-p", ""];
    if (model) args.push("-m", model);
    stdin = `${opts.system}\n\n---\n\n${opts.prompt}`;
  }

  const started = Date.now();
  const child = spawn(cmd, args, {
    cwd,
    uid: u?.uid,
    gid: u?.gid,
    env: {
      HOME: home,
      USER: RUN_USER,
      PATH: `${CLI_DIR}:${path.dirname(process.execPath)}:/usr/local/bin:/usr/bin:/bin`,
      LANG: "es_DO.UTF-8",
      NO_COLOR: "1",
      CI: "1",
      NODE_ENV: "production",
    } as NodeJS.ProcessEnv,
    stdio: ["pipe", "pipe", "pipe"],
  });
  child.stdin.end(stdin);
  queueMicrotask(() => push({ type: "phase", phase: "started" }));
  const killer = setTimeout(() => child.kill("SIGTERM"), TIMEOUT_MS);
  // Si quien pregunta se va, la CLI no sigue gastando el plan.
  if (opts.signal?.aborted) child.kill("SIGTERM");
  else opts.signal?.addEventListener("abort", () => child.kill("SIGTERM"), { once: true });

  let stderr = "";
  child.stderr.on("data", (d) => (stderr = (stderr + d.toString()).slice(-4000)));

  let full = "";
  let usage: { inputTokens?: number; outputTokens?: number; costUsd?: number } = {};
  let modelUsed: string | undefined;
  let failure: string | null = null;
  let buf = "";

  const queue: RunEvent[] = [];
  let wake: (() => void) | null = null;
  let ended = false;
  const push = (e: RunEvent) => {
    queue.push(e);
    wake?.();
  };

  const handle = (line: string) => {
    if (!line.trim()) return;
    let ev: Record<string, unknown>;
    try {
      ev = JSON.parse(line);
    } catch {
      return;
    }
    const ph = parsePhase(provider, ev);
    if (ph) push(ph);
    const delta = parseDelta(provider, ev);
    if (delta) {
      if (!full) push({ type: "phase", phase: "writing" });
      full += delta;
      push({ type: "delta", text: delta });
    }
    const fin = parseFinal(provider, ev);
    if (fin) {
      if (fin.text && !full) {
        full = fin.text;
        push({ type: "delta", text: fin.text });
      }
      usage = { ...usage, ...fin.usage };
      modelUsed = fin.model ?? modelUsed;
      if (fin.error) failure = fin.error;
    }
  };

  child.stdout.on("data", (d) => {
    buf += d.toString();
    let i;
    while ((i = buf.indexOf("\n")) >= 0) {
      handle(buf.slice(0, i));
      buf = buf.slice(i + 1);
    }
  });
  child.on("close", (code) => {
    clearTimeout(killer);
    handle(buf);
    if (!full && (code !== 0 || failure)) push({ type: "error", message: explain(provider, failure ?? stderr, code) });
    else push({ type: "done", text: full, usage: { ...usage, durationMs: Date.now() - started }, model: modelUsed ?? model });
    ended = true;
    wake?.();
  });
  child.on("error", (err) => {
    push({ type: "error", message: `No se pudo ejecutar ${PROVIDERS[provider].label}: ${err.message}` });
    ended = true;
    wake?.();
  });

  while (true) {
    if (queue.length) {
      const e = queue.shift()!;
      yield e;
      if (e.type !== "delta") return;
      continue;
    }
    if (ended) return;
    await new Promise<void>((r) => (wake = r));
    wake = null;
  }
}

/** Razonamiento y arranque de cada CLI (solo lo que cada una publica en su salida JSON). */
function parsePhase(p: AiProvider, ev: Record<string, unknown>): RunEvent | null {
  if (p === "claude" && ev.type === "system" && ev.subtype === "init") return { type: "phase", phase: "started", model: ev.model as string };
  if (p === "claude" && ev.type === "stream_event") {
    const e = ev.event as { type?: string; content_block?: { type?: string }; delta?: { type?: string; thinking?: string } };
    if (e?.type === "content_block_start" && e.content_block?.type === "thinking") return { type: "phase", phase: "thinking" };
    if (e?.type === "content_block_delta" && e.delta?.type === "thinking_delta" && e.delta.thinking) return { type: "phase", phase: "thinking", text: e.delta.thinking };
  }
  if (p === "codex" && (ev.type === "item.completed" || ev.type === "item.started")) {
    const item = ev.item as { type?: string; text?: string };
    if (item?.type === "reasoning") return { type: "phase", phase: "thinking", text: ev.type === "item.completed" ? item.text : undefined };
  }
  if (p === "gemini" && ev.type === "init") return { type: "phase", phase: "started", model: typeof ev.model === "string" ? ev.model : undefined };
  return null;
}

function parseDelta(p: AiProvider, ev: Record<string, unknown>): string | null {
  if (p === "claude" && ev.type === "stream_event") {
    const e = ev.event as { type?: string; delta?: { type?: string; text?: string } };
    if (e?.type === "content_block_delta" && e.delta?.type === "text_delta") return e.delta.text ?? null;
  }
  if (p === "gemini" && ev.type === "message" && ev.role === "assistant" && typeof ev.content === "string") return ev.content;
  return null;
}

function parseFinal(p: AiProvider, ev: Record<string, unknown>): { text?: string; usage?: { inputTokens?: number; outputTokens?: number; costUsd?: number }; model?: string; error?: string } | null {
  if (p === "claude" && ev.type === "result") {
    const u = ev.usage as { input_tokens?: number; output_tokens?: number; cache_read_input_tokens?: number; cache_creation_input_tokens?: number } | undefined;
    return {
      text: typeof ev.result === "string" ? ev.result : undefined,
      usage: {
        inputTokens: (u?.input_tokens ?? 0) + (u?.cache_read_input_tokens ?? 0) + (u?.cache_creation_input_tokens ?? 0),
        outputTokens: u?.output_tokens,
        costUsd: typeof ev.total_cost_usd === "number" ? ev.total_cost_usd : undefined,
      },
      error: ev.is_error ? String(ev.result ?? "Error") : undefined,
    };
  }
  if (p === "claude" && ev.type === "system" && ev.subtype === "init") return { model: ev.model as string };
  if (p === "codex") {
    if (ev.type === "item.completed") {
      const item = ev.item as { type?: string; text?: string };
      if (item?.type === "agent_message" && item.text) return { text: item.text };
    }
    if (ev.type === "turn.completed") {
      const u = ev.usage as { input_tokens?: number; output_tokens?: number } | undefined;
      return { usage: { inputTokens: u?.input_tokens, outputTokens: u?.output_tokens } };
    }
    if (ev.type === "turn.failed" || ev.type === "error") {
      const e = (ev.error as { message?: string }) ?? ev;
      return { error: String((e as { message?: string }).message ?? "Error") };
    }
  }
  if (p === "gemini") {
    if (ev.type === "init" && typeof ev.model === "string") return { model: ev.model };
    if (ev.type === "result") {
      const st = ev.stats as { input_tokens?: number; output_tokens?: number } | undefined;
      return { usage: { inputTokens: st?.input_tokens, outputTokens: st?.output_tokens }, error: ev.status === "error" ? String((ev.error as { message?: string })?.message ?? "Error") : undefined };
    }
  }
  return null;
}

function explain(p: AiProvider, raw: string, code: number | null) {
  const t = raw.toLowerCase();
  if (/login|log in|auth|credential|unauthori|not logged|sign in/.test(t))
    return `${PROVIDERS[p].label} no tiene la sesión iniciada en el servidor. Ve a IA 360 › Conexiones para conectarla.`;
  if (/rate|limit|quota|usage limit|429/.test(t)) return `${PROVIDERS[p].label}: alcanzaste el límite de uso de tu plan por ahora. Prueba más tarde o usa otro proveedor.`;
  return `${PROVIDERS[p].label} falló${code != null ? ` (código ${code})` : ""}: ${raw.trim().split("\n").slice(-3).join(" ").slice(0, 300) || "sin detalle"}`;
}
