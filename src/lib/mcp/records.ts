import "server-only";
import { and, desc, eq, getTableColumns, isNull, like, or, type SQL } from "drizzle-orm";
import type { MySqlColumn, MySqlTable } from "drizzle-orm/mysql-core";
import { db, schema } from "@/db";
import { can } from "@/lib/auth/permissions";
import type { ToolCtx } from "./tools";
import { likeText } from "@/lib/utils";

/** Tablas que el MCP puede leer. Las de sesiones, 2FA, bóveda, llaves e integraciones no están. */
const TABLES = {
  projects: schema.projects,
  tasks: schema.tasks,
  milestones: schema.milestones,
  clients: schema.clients,
  invoices: schema.invoices,
  invoiceLines: schema.invoiceLines,
  payments: schema.payments,
  ecfSequences: schema.ecfSequences,
  financeEntries: schema.financeEntries,
  financeAccounts: schema.financeAccounts,
  financeTransfers: schema.financeTransfers,
  goals: schema.goals,
  events: schema.events,
  servers: schema.servers,
  domains: schema.domains,
  monitors: schema.monitors,
  monitorChecks: schema.monitorChecks,
  alerts: schema.alerts,
  bookingTypes: schema.bookingTypes,
  bookings: schema.bookings,
  files: schema.files,
  marketWatchlist: schema.marketWatchlist,
  marketHoldings: schema.marketHoldings,
  marketAlerts: schema.marketAlerts,
  activityLog: schema.activityLog,
  aiConversations: schema.aiConversations,
  aiPrompts: schema.aiPrompts,
  webhooks: schema.webhooks,
  webhookDeliveries: schema.webhookDeliveries,
  hookBins: schema.hookBins,
  apiLibrary: schema.apiLibrary,
  envVariables: schema.envVariables,
  projectMembers: schema.projectMembers,
  invitations: schema.invitations,
  mailAccounts: schema.mailAccounts,
  terminalCommands: schema.terminalCommands,
  users: schema.users,
  legalTemplates: schema.legalTemplates,
  legalDocuments: schema.legalDocuments,
  legalEvents: schema.legalEvents,
  fileRequests: schema.fileRequests,
  payables: schema.payables,
  recurringExpenses: schema.recurringExpenses,
  igContacts: schema.igContacts,
  igMessages: schema.igMessages,
} as const satisfies Record<string, MySqlTable>;

export const RECORD_TABLES = Object.keys(TABLES) as [keyof typeof TABLES, ...(keyof typeof TABLES)[]];

/** Columnas que nunca salen: secretos, hashes, certificados, valores de variables. */
export const SECRET_COLUMN = /secret|hash|token|password|sealed|cipher|totp|credential|private|cert|encrypted|fingerprint|backup/i;
const hidden = (table: string, col: string) => (SECRET_COLUMN.test(col) && !(table === "legalDocuments" && /^(pdfHash|signedPdfHash)$/.test(col))) || (table === "envVariables" && col === "value") || (table === "invitations" && col === "token");

export async function readRecords(
  a: { table: keyof typeof TABLES; where?: Record<string, string | number | boolean | null>; search?: string; limit: number },
  ctx: ToolCtx,
) {
  const [u] = await db().select({ role: schema.users.role }).from(schema.users).where(eq(schema.users.id, ctx.userId)).limit(1);
  if (!u || !can(u.role, "settings.workspace")) throw new Error("Leer tablas por el MCP es solo para Owner o Admin.");
  const t = TABLES[a.table] as MySqlTable;
  const cols = getTableColumns(t) as Record<string, MySqlColumn>;
  const conds: SQL[] = [];
  for (const [k, v] of Object.entries(a.where ?? {})) {
    const c = cols[k];
    if (!c) throw new Error(`La tabla ${a.table} no tiene la columna «${k}». Columnas: ${Object.keys(cols).join(", ")}`);
    if (hidden(a.table, k)) throw new Error(`No se puede filtrar por «${k}».`);
    conds.push(v === null ? isNull(c) : eq(c, v));
  }
  if (ctx.projectId && cols.projectId) conds.push(eq(cols.projectId, ctx.projectId));
  else if (ctx.projectId && a.table !== "projects") throw new Error("Esta llave está limitada a un proyecto: solo puede leer tablas que tengan projectId.");
  if (ctx.projectId && a.table === "projects") conds.push(eq(cols.id, ctx.projectId));
  if (a.search) {
    const text = Object.entries(cols).filter(([k, c]) => !hidden(a.table, k) && /char|text/i.test(c.getSQLType()));
    if (text.length) conds.push(or(...text.map(([, c]) => like(c, `%${likeText(a.search!)}%`)))!);
  }
  const order = cols.createdAt ?? cols.id;
  const rows = await db()
    .select()
    .from(t)
    .where(conds.length ? and(...conds) : undefined)
    .orderBy(desc(order))
    .limit(a.limit);
  return {
    table: a.table,
    columns: Object.keys(cols).filter((k) => !hidden(a.table, k)),
    rows: (rows as Record<string, unknown>[]).map((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, hidden(a.table, k) ? (v == null ? null : "•••") : v]))),
  };
}
