import {
  mysqlTable,
  varchar,
  text,
  boolean,
  datetime,
  date,
  int,
  bigint,
  double,
  json,
  mysqlEnum,
  mediumtext,
  decimal,
  primaryKey,
  index,
  uniqueIndex,
} from "drizzle-orm/mysql-core";
import { sql } from "drizzle-orm";

const id = (name = "id") => varchar(name, { length: 26 });
const createdAt = () => datetime("created_at", { mode: "date" }).notNull().default(sql`CURRENT_TIMESTAMP`);
const updatedAt = () =>
  datetime("updated_at", { mode: "date" }).notNull().default(sql`CURRENT_TIMESTAMP`).$onUpdate(() => new Date());

export const ROLES = ["owner", "admin", "editor", "viewer"] as const;
export type Role = (typeof ROLES)[number];

// ─── Identidad ────────────────────────────────────────────────────
export const users = mysqlTable(
  "users",
  {
    id: id().primaryKey(),
    email: varchar("email", { length: 255 }).notNull(),
    name: varchar("name", { length: 120 }).notNull(),
    image: varchar("image", { length: 500 }),
    role: mysqlEnum("role", ROLES).notNull().default("viewer"),
    /** Clave TOTP cifrada con la clave maestra (null = 2FA sin configurar). */
    totpKey: text("totp_key"),
    totpEnabled: boolean("totp_enabled").notNull().default(false),
    /** Contraseña (scrypt) para entrar con correo; null = solo Google/GitHub. */
    passwordHash: varchar("password_hash", { length: 255 }),
    failedLogins: int("failed_logins").notNull().default(0),
    lockedUntil: datetime("locked_until", { mode: "date" }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("users_email_uq").on(t.email)],
);

export const oauthAccounts = mysqlTable(
  "oauth_accounts",
  {
    provider: mysqlEnum("provider", ["google", "github"]).notNull(),
    providerUserId: varchar("provider_user_id", { length: 191 }).notNull(),
    userId: id("user_id").notNull(),
    email: varchar("email", { length: 255 }),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.provider, t.providerUserId] }), index("oauth_user_idx").on(t.userId)],
);

export const sessions = mysqlTable(
  "sessions",
  {
    /** SHA-256 del token de la cookie; el token en claro nunca se guarda. */
    id: varchar("id", { length: 64 }).primaryKey(),
    userId: id("user_id").notNull(),
    expiresAt: datetime("expires_at", { mode: "date" }).notNull(),
    twoFactorVerifiedAt: datetime("two_factor_verified_at", { mode: "date" }),
    ip: varchar("ip", { length: 64 }),
    userAgent: varchar("user_agent", { length: 300 }),
    createdAt: createdAt(),
    lastSeenAt: datetime("last_seen_at", { mode: "date" }).notNull().default(sql`CURRENT_TIMESTAMP`),
  },
  (t) => [index("sessions_user_idx").on(t.userId)],
);

export const backupCodes = mysqlTable(
  "backup_codes",
  {
    id: id().primaryKey(),
    userId: id("user_id").notNull(),
    codeHash: varchar("code_hash", { length: 64 }).notNull(),
    usedAt: datetime("used_at", { mode: "date" }),
    createdAt: createdAt(),
  },
  (t) => [index("backup_user_idx").on(t.userId)],
);

// ─── Ajustes ──────────────────────────────────────────────────────
export const settings = mysqlTable(
  "settings",
  {
    scope: mysqlEnum("scope", ["user", "workspace"]).notNull(),
    ownerId: varchar("owner_id", { length: 26 }).notNull(),
    key: varchar("key", { length: 80 }).notNull(),
    value: json("value").notNull(),
    updatedAt: updatedAt(),
  },
  (t) => [primaryKey({ columns: [t.scope, t.ownerId, t.key] })],
);

// ─── Vault ────────────────────────────────────────────────────────
export const VAULT_KINDS = ["password", "api_key", "ssh_key", "server", "note"] as const;
export type VaultKind = (typeof VAULT_KINDS)[number];

export const vaultItems = mysqlTable(
  "vault_items",
  {
    id: id().primaryKey(),
    ownerId: id("owner_id").notNull(),
    projectId: varchar("project_id", { length: 26 }),
    kind: mysqlEnum("kind", VAULT_KINDS).notNull(),
    name: varchar("name", { length: 160 }).notNull(),
    username: varchar("username", { length: 255 }),
    url: varchar("url", { length: 500 }),
    /** Secreto cifrado (AES-256-GCM). */
    secret: text("secret").notNull(),
    /** Notas cifradas, opcionales. */
    notes: text("notes"),
    tags: json("tags").$type<string[]>().notNull(),
    lastRevealedAt: datetime("last_revealed_at", { mode: "date" }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("vault_owner_idx").on(t.ownerId), index("vault_project_idx").on(t.projectId)],
);

// ─── Actividad ────────────────────────────────────────────────────
export const activityLog = mysqlTable(
  "activity_log",
  {
    id: bigint("id", { mode: "number", unsigned: true }).autoincrement().primaryKey(),
    actorId: varchar("actor_id", { length: 26 }),
    verb: varchar("verb", { length: 60 }).notNull(),
    entityType: varchar("entity_type", { length: 40 }).notNull(),
    entityId: varchar("entity_id", { length: 64 }),
    projectId: varchar("project_id", { length: 26 }),
    summary: varchar("summary", { length: 300 }).notNull(),
    meta: json("meta").$type<Record<string, unknown>>(),
    ip: varchar("ip", { length: 64 }),
    createdAt: createdAt(),
  },
  (t) => [
    index("activity_created_idx").on(t.createdAt),
    index("activity_project_idx").on(t.projectId),
    index("activity_entity_idx").on(t.entityType),
  ],
);

// ─── Proyectos ────────────────────────────────────────────────────
export const PROJECT_STATUSES = ["active", "paused", "done", "archived"] as const;
export type ProjectStatus = (typeof PROJECT_STATUSES)[number];

export const projects = mysqlTable(
  "projects",
  {
    id: id().primaryKey(),
    slug: varchar("slug", { length: 80 }).notNull(),
    /** Prefijo de las tareas, p. ej. MTX → MTX-12. */
    key: varchar("key", { length: 8 }).notNull(),
    name: varchar("name", { length: 120 }).notNull(),
    client: varchar("client", { length: 120 }),
    /** Cliente de facturación (Fase 2): une facturas, correos y contactos al proyecto. */
    clientId: varchar("client_id", { length: 26 }),
    description: text("description"),
    color: varchar("color", { length: 16 }).notNull().default("#22c55e"),
    status: mysqlEnum("status", PROJECT_STATUSES).notNull().default("active"),
    dueDate: date("due_date", { mode: "string" }),
    repo: varchar("repo", { length: 160 }),
    domain: varchar("domain", { length: 160 }),
    server: varchar("server", { length: 120 }),
    taskCounter: int("task_counter").notNull().default(0),
    createdBy: id("created_by").notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("projects_slug_uq").on(t.slug), uniqueIndex("projects_key_uq").on(t.key)],
);

export const TASK_STATUSES = ["todo", "doing", "review", "done"] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];
export const TASK_PRIORITIES = ["low", "medium", "high", "urgent"] as const;
export type TaskPriority = (typeof TASK_PRIORITIES)[number];

export const tasks = mysqlTable(
  "tasks",
  {
    id: id().primaryKey(),
    projectId: id("project_id").notNull(),
    number: int("number").notNull(),
    title: varchar("title", { length: 200 }).notNull(),
    description: text("description"),
    status: mysqlEnum("status", TASK_STATUSES).notNull().default("todo"),
    priority: mysqlEnum("priority", TASK_PRIORITIES).notNull().default("medium"),
    /** Orden dentro de la columna (fraccional para mover sin renumerar). */
    position: double("position").notNull().default(0),
    assigneeId: varchar("assignee_id", { length: 26 }),
    dueDate: date("due_date", { mode: "string" }),
    labels: json("labels").$type<string[]>().notNull(),
    completedAt: datetime("completed_at", { mode: "date" }),
    createdBy: id("created_by").notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("tasks_project_status_idx").on(t.projectId, t.status, t.position),
    uniqueIndex("tasks_project_number_uq").on(t.projectId, t.number),
  ],
);

export const milestones = mysqlTable(
  "milestones",
  {
    id: id().primaryKey(),
    projectId: id("project_id").notNull(),
    name: varchar("name", { length: 160 }).notNull(),
    dueDate: date("due_date", { mode: "string" }),
    done: boolean("done").notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [index("milestones_project_idx").on(t.projectId)],
);

// ═══════════════════════════ FASE 2 ═══════════════════════════════

// ─── Integraciones (tokens OAuth cifrados) ────────────────────────
export const integrations = mysqlTable(
  "integrations",
  {
    id: id().primaryKey(),
    userId: id("user_id").notNull(),
    provider: mysqlEnum("provider", ["google", "github"]).notNull(),
    account: varchar("account", { length: 255 }).notNull(),
    scopes: text("scopes").notNull(),
    accessToken: text("access_token").notNull(),
    refreshToken: text("refresh_token"),
    expiresAt: datetime("expires_at", { mode: "date" }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("integrations_user_provider_account_uq").on(t.userId, t.provider, t.account)],
);

// ─── Equipo ───────────────────────────────────────────────────────
export const invitations = mysqlTable(
  "invitations",
  {
    id: id().primaryKey(),
    email: varchar("email", { length: 255 }).notNull(),
    role: mysqlEnum("role", ROLES).notNull().default("viewer"),
    invitedBy: id("invited_by").notNull(),
    acceptedAt: datetime("accepted_at", { mode: "date" }),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("invitations_email_uq").on(t.email)],
);

export const projectMembers = mysqlTable(
  "project_members",
  {
    projectId: id("project_id").notNull(),
    userId: id("user_id").notNull(),
    role: varchar("role", { length: 60 }).notNull().default("Colaborador"),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.projectId, t.userId] })],
);

// ─── Correo ───────────────────────────────────────────────────────
export const mailAccounts = mysqlTable("mail_accounts", {
  id: id().primaryKey(),
  ownerId: id("owner_id").notNull(),
  kind: mysqlEnum("kind", ["gmail", "imap"]).notNull(),
  label: varchar("label", { length: 80 }).notNull(),
  email: varchar("email", { length: 255 }).notNull(),
  color: varchar("color", { length: 16 }).notNull().default("#3b82f6"),
  integrationId: varchar("integration_id", { length: 26 }),
  imapHost: varchar("imap_host", { length: 160 }),
  imapPort: int("imap_port"),
  smtpHost: varchar("smtp_host", { length: 160 }),
  smtpPort: int("smtp_port"),
  username: varchar("username", { length: 255 }),
  /** Contraseña IMAP/SMTP cifrada. */
  password: text("password"),
  signature: text("signature"),
  isDefault: boolean("is_default").notNull().default(false),
  lastError: varchar("last_error", { length: 300 }),
  createdAt: createdAt(),
});

// ─── Calendario ───────────────────────────────────────────────────
export const events = mysqlTable(
  "events",
  {
    id: id().primaryKey(),
    ownerId: id("owner_id").notNull(),
    projectId: varchar("project_id", { length: 26 }),
    title: varchar("title", { length: 200 }).notNull(),
    startsAt: datetime("starts_at", { mode: "date" }).notNull(),
    endsAt: datetime("ends_at", { mode: "date" }).notNull(),
    allDay: boolean("all_day").notNull().default(false),
    location: varchar("location", { length: 255 }),
    notes: text("notes"),
    createdAt: createdAt(),
  },
  (t) => [index("events_range_idx").on(t.startsAt)],
);

// ─── Infraestructura ──────────────────────────────────────────────
export const servers = mysqlTable("servers", {
  id: id().primaryKey(),
  name: varchar("name", { length: 120 }).notNull(),
  provider: varchar("provider", { length: 80 }),
  host: varchar("host", { length: 255 }).notNull(),
  port: int("port").notNull().default(22),
  username: varchar("username", { length: 80 }).notNull().default("root"),
  authMethod: mysqlEnum("auth_method", ["password", "key"]).notNull().default("key"),
  /** Credencial (contraseña o llave privada) en el Vault. */
  vaultItemId: varchar("vault_item_id", { length: 26 }),
  os: varchar("os", { length: 80 }),
  panelUrl: varchar("panel_url", { length: 300 }),
  /** Huella SHA-256 de la llave del host (se fija en la primera conexión). */
  hostFingerprint: varchar("host_fingerprint", { length: 120 }),
  notes: text("notes"),
  tags: json("tags").$type<string[]>().notNull(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const domains = mysqlTable(
  "domains",
  {
    id: id().primaryKey(),
    name: varchar("name", { length: 253 }).notNull(),
    registrar: varchar("registrar", { length: 80 }),
    expiresAt: date("expires_at", { mode: "string" }),
    projectId: varchar("project_id", { length: 26 }),
    serverId: varchar("server_id", { length: 26 }),
    notes: text("notes"),
    sslIssuer: varchar("ssl_issuer", { length: 160 }),
    sslExpiresAt: datetime("ssl_expires_at", { mode: "date" }),
    sslError: varchar("ssl_error", { length: 300 }),
    dnsSnapshot: json("dns_snapshot").$type<Record<string, string[]>>(),
    lastCheckAt: datetime("last_check_at", { mode: "date" }),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("domains_name_uq").on(t.name)],
);

export const MONITOR_KINDS = ["http", "tcp", "ssl"] as const;
export const monitors = mysqlTable("monitors", {
  id: id().primaryKey(),
  name: varchar("name", { length: 120 }).notNull(),
  kind: mysqlEnum("kind", MONITOR_KINDS).notNull().default("http"),
  /** URL (http), host:puerto (tcp) o dominio (ssl). */
  target: varchar("target", { length: 500 }).notNull(),
  intervalSec: int("interval_sec").notNull().default(300),
  expectStatus: int("expect_status"),
  keyword: varchar("keyword", { length: 120 }),
  projectId: varchar("project_id", { length: 26 }),
  serverId: varchar("server_id", { length: 26 }),
  enabled: boolean("enabled").notNull().default(true),
  status: mysqlEnum("status", ["up", "down", "unknown"]).notNull().default("unknown"),
  consecutiveFailures: int("consecutive_failures").notNull().default(0),
  lastCheckAt: datetime("last_check_at", { mode: "date" }),
  lastLatencyMs: int("last_latency_ms"),
  lastError: varchar("last_error", { length: 300 }),
  createdAt: createdAt(),
});

export const monitorChecks = mysqlTable(
  "monitor_checks",
  {
    id: bigint("id", { mode: "number", unsigned: true }).autoincrement().primaryKey(),
    monitorId: id("monitor_id").notNull(),
    ok: boolean("ok").notNull(),
    statusCode: int("status_code"),
    latencyMs: int("latency_ms"),
    error: varchar("error", { length: 300 }),
    createdAt: createdAt(),
  },
  (t) => [index("checks_monitor_idx").on(t.monitorId, t.createdAt)],
);

export const alerts = mysqlTable(
  "alerts",
  {
    id: bigint("id", { mode: "number", unsigned: true }).autoincrement().primaryKey(),
    severity: mysqlEnum("severity", ["info", "warning", "critical"]).notNull().default("info"),
    title: varchar("title", { length: 200 }).notNull(),
    body: text("body"),
    href: varchar("href", { length: 300 }),
    /** Evita repetir la misma alerta (p. ej. "monitor:<id>:down"). */
    dedupeKey: varchar("dedupe_key", { length: 160 }),
    readAt: datetime("read_at", { mode: "date" }),
    createdAt: createdAt(),
  },
  (t) => [index("alerts_created_idx").on(t.createdAt), index("alerts_dedupe_idx").on(t.dedupeKey)],
);

export const terminalSessions = mysqlTable(
  "terminal_sessions",
  {
    id: id().primaryKey(),
    userId: id("user_id").notNull(),
    serverId: id("server_id").notNull(),
    /** SHA-256 del ticket de un solo uso que abre el WebSocket. */
    ticketHash: varchar("ticket_hash", { length: 64 }).notNull(),
    ticketExpiresAt: datetime("ticket_expires_at", { mode: "date" }).notNull(),
    ip: varchar("ip", { length: 64 }),
    startedAt: datetime("started_at", { mode: "date" }),
    endedAt: datetime("ended_at", { mode: "date" }),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("terminal_ticket_uq").on(t.ticketHash), index("terminal_server_idx").on(t.serverId)],
);

export const terminalCommands = mysqlTable(
  "terminal_commands",
  {
    id: bigint("id", { mode: "number", unsigned: true }).autoincrement().primaryKey(),
    sessionId: id("session_id").notNull(),
    command: text("command").notNull(),
    blocked: boolean("blocked").notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [index("terminal_cmd_session_idx").on(t.sessionId)],
);

// ─── Facturación ──────────────────────────────────────────────────
const money = (name: string) => decimal(name, { precision: 14, scale: 2, mode: "number" }).notNull().default(0);

export const clients = mysqlTable("clients", {
  id: id().primaryKey(),
  name: varchar("name", { length: 150 }).notNull(),
  /** RNC (9 dígitos) o cédula (11 dígitos). */
  rnc: varchar("rnc", { length: 11 }),
  kind: mysqlEnum("kind", ["company", "person", "foreign", "government"]).notNull().default("company"),
  email: varchar("email", { length: 255 }),
  ccEmails: varchar("cc_emails", { length: 500 }),
  phone: varchar("phone", { length: 40 }),
  address: varchar("address", { length: 255 }),
  contactName: varchar("contact_name", { length: 120 }),
  currency: mysqlEnum("currency", ["DOP", "USD"]).notNull().default("DOP"),
  /** El cliente retiene ITBIS/ISR al pagar (agente de retención). */
  withholds: boolean("withholds").notNull().default(false),
  notes: text("notes"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const ECF_TYPES = ["31", "32", "33", "34", "41", "43", "44", "45", "46", "47"] as const;
export type EcfType = (typeof ECF_TYPES)[number];

export const ecfSequences = mysqlTable(
  "ecf_sequences",
  {
    id: id().primaryKey(),
    type: mysqlEnum("type", ECF_TYPES).notNull(),
    nextNumber: bigint("next_number", { mode: "number" }).notNull(),
    endNumber: bigint("end_number", { mode: "number" }).notNull(),
    /** FechaVencimientoSecuencia. */
    expiresAt: date("expires_at", { mode: "string" }).notNull(),
    active: boolean("active").notNull().default(true),
    createdAt: createdAt(),
  },
  (t) => [index("ecf_seq_type_idx").on(t.type, t.active)],
);

export const INVOICE_STATUSES = ["draft", "issued", "paid", "void"] as const;
export type InvoiceStatus = (typeof INVOICE_STATUSES)[number];
export const ECF_STATUSES = ["none", "pending", "sent", "accepted", "conditional", "rejected", "error"] as const;
export type EcfStatus = (typeof ECF_STATUSES)[number];

export const invoices = mysqlTable(
  "invoices",
  {
    id: id().primaryKey(),
    number: int("number").notNull(),
    kind: mysqlEnum("kind", ["invoice", "quote"]).notNull().default("invoice"),
    clientId: id("client_id").notNull(),
    projectId: varchar("project_id", { length: 26 }),
    status: mysqlEnum("status", INVOICE_STATUSES).notNull().default("draft"),
    issueDate: date("issue_date", { mode: "string" }).notNull(),
    dueDate: date("due_date", { mode: "string" }),
    currency: mysqlEnum("currency", ["DOP", "USD"]).notNull().default("DOP"),
    exchangeRate: decimal("exchange_rate", { precision: 10, scale: 4, mode: "number" }).notNull().default(1),
    subtotal: money("subtotal"),
    discountTotal: money("discount_total"),
    itbisTotal: money("itbis_total"),
    itbisWithheld: money("itbis_withheld"),
    isrWithheld: money("isr_withheld"),
    total: money("total"),
    amountPaid: money("amount_paid"),
    notes: text("notes"),
    terms: text("terms"),
    paymentInfo: text("payment_info"),
    reminders: boolean("reminders").notNull().default(true),
    lastReminderAt: datetime("last_reminder_at", { mode: "date" }),
    sentAt: datetime("sent_at", { mode: "date" }),
    // e-CF
    ecfType: mysqlEnum("ecf_type", ECF_TYPES),
    encf: varchar("encf", { length: 13 }),
    ecfStatus: mysqlEnum("ecf_status", ECF_STATUSES).notNull().default("none"),
    trackId: varchar("track_id", { length: 80 }),
    ecfMessages: json("ecf_messages").$type<{ codigo?: number | string; valor: string }[]>(),
    securityCode: varchar("security_code", { length: 6 }),
    signedAt: varchar("signed_at", { length: 19 }),
    sequenceExpiresAt: date("sequence_expires_at", { mode: "string" }),
    signedXml: mediumtext("signed_xml"),
    qrUrl: varchar("qr_url", { length: 600 }),
    /** Notas de crédito/débito: factura que modifican y motivo. */
    referenceId: varchar("reference_id", { length: 26 }),
    modificationCode: varchar("modification_code", { length: 1 }),
    modificationReason: varchar("modification_reason", { length: 90 }),
    createdBy: id("created_by").notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("invoices_kind_number_uq").on(t.kind, t.number),
    uniqueIndex("invoices_encf_uq").on(t.encf),
    index("invoices_client_idx").on(t.clientId),
    index("invoices_project_idx").on(t.projectId),
  ],
);

export const invoiceLines = mysqlTable(
  "invoice_lines",
  {
    id: id().primaryKey(),
    invoiceId: id("invoice_id").notNull(),
    position: int("position").notNull(),
    description: varchar("description", { length: 500 }).notNull(),
    kind: mysqlEnum("kind", ["service", "good"]).notNull().default("service"),
    quantity: decimal("quantity", { precision: 12, scale: 2, mode: "number" }).notNull().default(1),
    unitPrice: money("unit_price"),
    discount: money("discount"),
    /** 18, 16 o 0 (exento). */
    itbisRate: int("itbis_rate").notNull().default(18),
  },
  (t) => [index("lines_invoice_idx").on(t.invoiceId)],
);

export const payments = mysqlTable(
  "payments",
  {
    id: id().primaryKey(),
    invoiceId: id("invoice_id").notNull(),
    amount: money("amount"),
    paidOn: date("paid_on", { mode: "string" }).notNull(),
    method: varchar("method", { length: 40 }).notNull().default("transferencia"),
    reference: varchar("reference", { length: 120 }),
    createdBy: id("created_by").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("payments_invoice_idx").on(t.invoiceId)],
);

export type User = typeof users.$inferSelect;
export type Session = typeof sessions.$inferSelect;
export type Project = typeof projects.$inferSelect;
export type Task = typeof tasks.$inferSelect;
export type VaultItem = typeof vaultItems.$inferSelect;
export type Activity = typeof activityLog.$inferSelect;
export type Integration = typeof integrations.$inferSelect;
export type MailAccount = typeof mailAccounts.$inferSelect;
export type Server = typeof servers.$inferSelect;
export type Domain = typeof domains.$inferSelect;
export type Monitor = typeof monitors.$inferSelect;
export type Client = typeof clients.$inferSelect;
export type Invoice = typeof invoices.$inferSelect;
export type InvoiceLine = typeof invoiceLines.$inferSelect;
export type CalendarEvent = typeof events.$inferSelect;
