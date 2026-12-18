import "server-only";
import fs from "node:fs/promises";
import path from "node:path";
import { providerStatus } from "./runner";

/** Ventana de uso de un plan: porcentaje gastado y cuándo se reinicia. */
export type QuotaWindow = { label: string; usedPercent: number; resetsAt: string | null };
export type PlanQuota = { provider: "claude" | "codex" | "gemini"; plan: string | null; account: string | null; windows: QuotaWindow[]; error?: string; note?: string };

let cache: { at: number; value: PlanQuota[] } | null = null;

const readJson = async <T>(p: string): Promise<T | null> => {
  try {
    return JSON.parse(await fs.readFile(p, "utf8")) as T;
  } catch {
    return null;
  }
};

/** Límites del plan de Claude (Pro/Max): los mismos que muestra /usage en Claude Code. */
async function claude(home: string): Promise<PlanQuota> {
  const base: PlanQuota = { provider: "claude", plan: null, account: null, windows: [] };
  const c = await readJson<{ claudeAiOauth?: { accessToken: string; expiresAt: number; subscriptionType?: string } }>(path.join(home, ".claude/.credentials.json"));
  const o = c?.claudeAiOauth;
  if (!o) return { ...base, error: "Sin sesión de Claude" };
  base.plan = o.subscriptionType ? o.subscriptionType.charAt(0).toUpperCase() + o.subscriptionType.slice(1) : null;
  if (o.expiresAt < Date.now()) return { ...base, note: "La sesión se renueva sola la próxima vez que uses Claude en Matrix." };
  const res = await fetch("https://api.anthropic.com/api/oauth/usage", {
    headers: { Authorization: `Bearer ${o.accessToken}`, "anthropic-beta": "oauth-2025-04-20", "User-Agent": "matrix/1.0" },
    signal: AbortSignal.timeout(10_000),
    cache: "no-store",
  }).catch(() => null);
  if (!res?.ok) return { ...base, error: `Claude no devolvió el uso (${res?.status ?? "sin respuesta"})` };
  const j = (await res.json()) as Record<string, { utilization?: number; resets_at?: string } | null>;
  const win = (k: string, label: string) => (j[k] && typeof j[k]!.utilization === "number" ? [{ label, usedPercent: j[k]!.utilization!, resetsAt: j[k]!.resets_at ?? null }] : []);
  return { ...base, windows: [...win("five_hour", "Sesión (5 h)"), ...win("seven_day", "Semana"), ...win("seven_day_opus", "Semana · Opus"), ...win("seven_day_sonnet", "Semana · Sonnet")] };
}

/** Límites del plan de ChatGPT (Plus/Pro) para Codex: los mismos que muestra /status. */
async function codex(home: string): Promise<PlanQuota> {
  const base: PlanQuota = { provider: "codex", plan: null, account: null, windows: [] };
  const a = await readJson<{ tokens?: { access_token: string; account_id: string } }>(path.join(home, ".codex/auth.json"));
  if (!a?.tokens?.access_token) return { ...base, error: "Sin sesión de ChatGPT" };
  const res = await fetch("https://chatgpt.com/backend-api/wham/usage", {
    headers: { Authorization: `Bearer ${a.tokens.access_token}`, "ChatGPT-Account-Id": a.tokens.account_id, "User-Agent": "matrix/1.0" },
    signal: AbortSignal.timeout(10_000),
    cache: "no-store",
  }).catch(() => null);
  if (!res?.ok) return { ...base, error: `ChatGPT no devolvió el uso (${res?.status ?? "sin respuesta"})` };
  const j = (await res.json()) as {
    email?: string;
    plan_type?: string;
    rate_limit?: { primary_window?: { used_percent: number; limit_window_seconds: number; reset_at: number }; secondary_window?: { used_percent: number; limit_window_seconds: number; reset_at: number } };
  };
  const w = (x: { used_percent: number; limit_window_seconds: number; reset_at: number } | undefined, fallback: string): QuotaWindow[] =>
    x ? [{ label: x.limit_window_seconds <= 6 * 3600 ? `Sesión (${Math.round(x.limit_window_seconds / 3600)} h)` : x.limit_window_seconds >= 6 * 86400 ? "Semana" : fallback, usedPercent: x.used_percent, resetsAt: new Date(x.reset_at * 1000).toISOString() }] : [];
  return {
    ...base,
    plan: j.plan_type ? j.plan_type.charAt(0).toUpperCase() + j.plan_type.slice(1) : null,
    account: j.email ?? null,
    windows: [...w(j.rate_limit?.primary_window, "Ventana corta"), ...w(j.rate_limit?.secondary_window, "Ventana larga")],
  };
}

/** Gemini no publica el uso del plan fuera de su CLI: se muestra lo medido en Matrix. */
async function gemini(home: string): Promise<PlanQuota> {
  const acc = await readJson<{ active?: string }>(path.join(home, ".gemini/google_accounts.json"));
  const st = providerStatus("gemini");
  return {
    provider: "gemini",
    plan: null,
    account: acc?.active ?? null,
    windows: [],
    note: st.connected ? "Google no publica el porcentaje de uso del plan; abajo tienes el uso medido en Matrix." : "Inicia sesión con tu cuenta de Google para usar Gemini.",
  };
}

export async function planQuotas(force = false): Promise<PlanQuota[]> {
  if (!force && cache && Date.now() - cache.at < 120_000) return cache.value;
  const home = providerStatus("claude").home;
  const value = await Promise.all([claude(home), codex(home), gemini(home)]);
  cache = { at: Date.now(), value };
  return value;
}

/** «se reinicia en 3 h 20 min». */
export function fmtReset(iso: string | null) {
  if (!iso) return "";
  const ms = Date.parse(iso) - Date.now();
  if (ms <= 0) return "se reinicia ya";
  const h = Math.floor(ms / 3600000);
  const m = Math.round((ms % 3600000) / 60000);
  return h >= 24 ? `se reinicia en ${Math.round(h / 24)} d` : h ? `se reinicia en ${h} h ${m} min` : `se reinicia en ${m} min`;
}
