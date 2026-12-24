import "server-only";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { borrowedSession } from "@/lib/auth/as-user";
import type { SessionWithUser } from "@/lib/auth/session";
import { ACTION_CATALOG, type CatalogEntry } from "./action-catalog";
import * as ai from "@/lib/actions/ai";
import * as billing from "@/lib/actions/billing";
import * as booking from "@/lib/actions/booking";
import * as budget from "@/lib/actions/budget";
import * as calendar from "@/lib/actions/calendar";
import * as dev from "@/lib/actions/dev";
import * as dns from "@/lib/actions/dns";
import * as domainVerify from "@/lib/actions/domain-verify";
import * as envVars from "@/lib/actions/env-vars";
import * as fileRequests from "@/lib/actions/file-requests";
import * as payables from "@/lib/actions/payables";
import * as files from "@/lib/actions/files";
import * as finance from "@/lib/actions/finance";
import * as github from "@/lib/actions/github";
import * as ha from "@/lib/actions/ha";
import * as infra from "@/lib/actions/infra";
import * as instagram from "@/lib/actions/instagram";
import * as legal from "@/lib/actions/legal";
import * as mail from "@/lib/actions/mail";
import * as market from "@/lib/actions/market";
import * as music from "@/lib/actions/music";
import * as panel from "@/lib/actions/panel";
import * as planning from "@/lib/actions/planning";
import * as projectFiles from "@/lib/actions/project-files";
import * as projects from "@/lib/actions/projects";
import * as settings from "@/lib/actions/settings";
import * as team from "@/lib/actions/team";
import type { ToolCtx } from "./tools";

type Fn = (...a: unknown[]) => Promise<unknown>;
export const MODULES: Record<string, Record<string, unknown>> = {
  ai, billing, booking, budget, calendar, dev, dns, "domain-verify": domainVerify, "env-vars": envVars, "file-requests": fileRequests, payables, files, finance, github, ha, infra, instagram, legal, mail, market, music, panel, planning, "project-files": projectFiles, projects, settings, team,
};

/** Forma de los argumentos que el catálogo no puede leer solo del código. */
const HINTS: Record<string, string> = {
  "billing.saveInvoice":
    "payload: { id?, kind: 'invoice'|'quote', clientId, projectId?, issueDate: YYYY-MM-DD, dueDate?, currency: 'DOP'|'USD', exchangeRate? y exchangeRateManual? (en USD, sin exchangeRateManual: true Matrix pone sola la venta del Banco Central del día y la fija al emitir), ecfType?: 'E31'|'E32'|'E33'|'E34'|'E44'|'E45'…, notes?, terms?, paymentInfo?, reminders?, referenceId?, modificationCode?, modificationReason?, lines: [{ description, quantity, unitPrice, itbisRate (0|16|18), discount? }] }. Guarda borrador; luego billing.issueInvoice(id) lo emite a la DGII.",
  "billing.fxRateFor": "day: YYYY-MM-DD. Devuelve la tasa del Banco Central (compra y venta) de ese día o del último día hábil antes.",
  "legal.saveLegalDocument": "payload: { id? (borrador), templateId, clientId?, projectId?, title, data: { clave del cuestionario: valor } }. Lee las plantillas con records_list table legalTemplates (fields = el cuestionario). Crea o edita un borrador.",
  "file-requests.createFileRequest": "raw: { projectId, title, items: 'un documento por línea', message?, recipientName?, recipientEmail?, days? (1-90, 14), folder?, sendEmail? (true) }. Crea el enlace para que el cliente suba documentos a Archivos del proyecto; confirma con Julio antes de enviar el correo.",
  "payables.savePayable": "formulario: description, category, amount, currency (DOP|USD), scope (business|personal), dueDate YYYY-MM-DD, issueDate?, supplierName?, supplierRnc?, ncf?, itbis?, expenseType? (606), projectId?, accountId?, notes?. Factura por pagar.",
  "payables.markPayablePaid": "formulario: id, date YYYY-MM-DD, amount, accountId?, paymentMethod (01-07, 02 transferencia), exchangeRate? (USD), ncf?. Crea el gasto en Ingresos y gastos.",
  "payables.saveRecurring": "formulario: description, category, amount, currency, scope, frequency (weekly|biweekly|monthly|quarterly|yearly), startDate YYYY-MM-DD, endDate?, leadDays? (5), accountId?, supplierName?, expenseType?, notes?.",
  "legal.sendLegalDocument": "payload: { id, signerName, signerEmail, signerPhone?, days?, sendEmail? }. Congela el PDF y envía el enlace de aceptación; confirma con Julio antes.",
  "calendar.saveBoardEvent": "raw: { itemId? ('m:<id>' o 'g:<integración>:<evento>' al editar), calendarId: 'matrix' | 'google:<integración>', title, allDay, start, end (días YYYY-MM-DD con fin exclusivo si allDay; si no, ISO), location?, description? }",
  "planning.planPreview": "input: { days?: 1-10, workStart?: 5-12, workEnd?: 13-23, projectId? }",
  "planning.createSubtasks": "items: [{ title, estimateHours, description? }]",
  "planning.planCommit": "blocks: [{ taskId, start: epoch ms, end: epoch ms }]",
  "mail.bulkMail": "action: 'read'|'unread'|'star'|'unstar'|'archive'|'trash'|'spam'|'inbox'",
  "ha.haLoadConfig": "k: 'automation'|'script'|'scene'",
  "ha.haSaveConfig": "k: 'automation'|'script'|'scene'; config: objeto YAML/JSON de Home Assistant",
  "ha.haDeleteConfig": "k: 'automation'|'script'|'scene'",
  "ha.haCall": "Llamada a un servicio de Home Assistant; las acciones críticas (cerraduras, alarma) piden opts.confirmed = true tras confirmar con Julio.",
  "domain-verify.verifyDomainRecords": "records: [{ id, type: 'A'|'AAAA'|'CNAME'|'TXT'|'CAA'|'MX', name ('@' o subdominio), value }]",
  "ai.updateConversation": "input: { op: 'unread'|'pin'|'archive', value: boolean } | { op: 'rename', title } | { op: 'project', projectId|null } | { op: 'section', section|null } | { op: 'delete' }",
  "music.musicControl": "raw: { op: 'play', deviceId?, contextUri?, uris?, offset? } | { op: 'pause' } | { op: 'next' } | { op: 'previous' } | { op: 'seek', ms } | { op: 'volume', percent } | { op: 'shuffle', state } | { op: 'repeat', state: 'off'|'track'|'context' } | { op: 'transfer', deviceId } | { op: 'queue', uri }",
  "env-vars.syncEnvVariables": "input: la lista completa de variables [{ id?, key, value, environments… }] tal como la guarda la página de variables (reemplaza la lista).",
  "panel.savePanel": "input: el objeto Panel completo devuelto por panel.readPanel, con tus cambios.",
};

export function describeAction(e: CatalogEntry) {
  const shape =
    e.kind === "args"
      ? `args (en orden, como lista u objeto por nombre): ${(e.params ?? []).map((p, i) => `${p}: ${e.types?.[i] ?? "?"}`).join(", ") || "ninguno"}`
      : `campos del formulario: ${(e.fields ?? []).join(", ") || "(ver la página)"}`;
  return { id: e.id, read: e.read, what: e.doc || undefined, input: shape, hint: HINTS[e.id] };
}

export function catalog(filter?: string) {
  const q = filter?.trim().toLowerCase();
  return ACTION_CATALOG.filter((e) => !q || e.id.toLowerCase().includes(q) || e.doc.toLowerCase().includes(q) || e.mod === q).map(describeAction);
}

/** Objeto plano → FormData, como lo enviaría el formulario de la página. */
export function toForm(args: Record<string, unknown>) {
  const f = new FormData();
  for (const [k, v] of Object.entries(args)) {
    if (v === undefined || v === null || v === false) continue;
    if (Array.isArray(v)) for (const x of v) f.append(k, typeof x === "object" ? JSON.stringify(x) : String(x));
    else if (v === true) f.append(k, "on");
    else f.append(k, typeof v === "object" ? JSON.stringify(v) : String(v));
  }
  return f;
}

const isRedirect = (e: unknown): e is { digest: string } => !!e && typeof e === "object" && "digest" in e && typeof (e as { digest: unknown }).digest === "string";

export class BridgeError extends Error {}

/** Corre una acción del servidor de Matrix como el dueño de la llave. */
export async function runAction(id: string, raw: unknown, ctx: ToolCtx) {
  const entry = ACTION_CATALOG.find((e) => e.id === id);
  if (!entry) throw new BridgeError(`No existe la acción «${id}». Usa actions_catalog para ver las disponibles.`);
  if (!entry.read && ctx.scope !== "write") throw new BridgeError("Esta llave de Matrix es de solo lectura.");
  if (ctx.projectId) throw new BridgeError("Las acciones del sistema necesitan una llave sin límite de proyecto.");
  const fn = MODULES[entry.mod]?.[entry.fn] as Fn | undefined;
  if (typeof fn !== "function") throw new BridgeError(`La acción «${id}» ya no existe en el código.`);

  let call: unknown[];
  if (entry.kind === "args") {
    const params = entry.params ?? [];
    if (Array.isArray(raw)) call = raw;
    else if (raw && typeof raw === "object") {
      const o = raw as Record<string, unknown>;
      // Con un solo parámetro objeto se acepta también el objeto directamente.
      call = params.length === 1 && !(params[0] in o) ? [o] : params.map((p) => o[p]);
    } else call = raw === undefined ? [] : [raw];
  } else {
    const form = toForm(raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {});
    call = entry.kind === "prevForm" ? [undefined, form] : [form];
  }

  const [user] = await db().select().from(schema.users).where(eq(schema.users.id, ctx.userId)).limit(1);
  if (!user) throw new BridgeError("El dueño de esta llave ya no existe.");
  const now = new Date();
  const borrowed: SessionWithUser = {
    user,
    session: {
      id: `mcp:${ctx.keyId}`,
      userId: user.id,
      expiresAt: new Date(now.getTime() + 60_000),
      // 2FA hecho pero no reciente: las acciones con authorizeStepUp siguen pidiendo el código en la web.
      twoFactorVerifiedAt: new Date(0),
      ip: null,
      userAgent: "Matrix MCP",
      createdAt: now,
      lastSeenAt: now,
    },
  };

  try {
    const out = await borrowedSession.run(borrowed, () => fn(...call));
    if (out && typeof out === "object" && "error" in out && (out as { error?: unknown }).error)
      throw new BridgeError(String((out as { error: unknown }).error) + ("fieldErrors" in out ? ` ${JSON.stringify((out as { fieldErrors: unknown }).fieldErrors)}` : ""));
    if (out && typeof out === "object" && "ok" in out && (out as { ok: unknown }).ok === false)
      throw new BridgeError(String((out as { error?: unknown; message?: unknown }).error ?? (out as { message?: unknown }).message ?? "La acción no se pudo completar."));
    return out ?? { ok: true };
  } catch (e) {
    if (isRedirect(e)) {
      if (e.digest.startsWith("NEXT_REDIRECT")) return { ok: true, redirect: e.digest.split(";")[2] ?? null };
      if (e.digest.includes("NOT_FOUND")) throw new BridgeError("No se encontró lo que pediste.");
    }
    throw e;
  }
}
