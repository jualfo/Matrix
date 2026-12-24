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
    /** Cuándo terminó (o saltó) el recorrido de bienvenida; null = mostrarlo. */
    onboardedAt: datetime("onboarded_at", { mode: "date" }),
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
    /** Dónde vive el código en un servidor de Infra (para ver y editar sus archivos por SSH). */
    serverId: varchar("server_id", { length: 26 }),
    serverPath: varchar("server_path", { length: 500 }),
    /** Acceso directo por FTP/FTPS/SFTP cuando la web no está en un servidor de Infra. */
    ftpProtocol: mysqlEnum("ftp_protocol", ["ftp", "ftps", "sftp"]),
    ftpHost: varchar("ftp_host", { length: 255 }),
    ftpPort: int("ftp_port"),
    ftpUser: varchar("ftp_user", { length: 120 }),
    /** Contraseña cifrada con seal(). */
    ftpSecret: text("ftp_secret"),
    ftpPath: varchar("ftp_path", { length: 500 }),
    /** Huella SSH (solo SFTP), fijada en la primera conexión. */
    ftpFingerprint: varchar("ftp_fingerprint", { length: 120 }),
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
    /** Subtarea de otra tarea (desglose manual o con IA). */
    parentId: varchar("parent_id", { length: 26 }),
    /** Inicio planificado para el cronograma (Gantt). */
    startDate: date("start_date", { mode: "string" }),
    dueDate: date("due_date", { mode: "string" }),
    /** Horas estimadas: el planificador reserva ese tiempo en el calendario. */
    estimateHours: decimal("estimate_hours", { precision: 5, scale: 1, mode: "number" }),
    /** Evento de Google Calendar reservado por el planificador. */
    scheduledEventId: varchar("scheduled_event_id", { length: 200 }),
    scheduledAt: datetime("scheduled_at", { mode: "date" }),
    labels: json("labels").$type<string[]>().notNull(),
    completedAt: datetime("completed_at", { mode: "date" }),
    createdBy: id("created_by").notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("tasks_project_status_idx").on(t.projectId, t.status, t.position),
    uniqueIndex("tasks_project_number_uq").on(t.projectId, t.number),
    index("tasks_parent_idx").on(t.parentId),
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
    provider: mysqlEnum("provider", ["google", "github", "spotify"]).notNull(),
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
    /** Si es un subdominio (matrix.juliojimenezdev.com), el dominio registrado del que cuelga. */
    parentId: varchar("parent_id", { length: 26 }),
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

/** Tasa de referencia del dólar del Banco Central (mercado spot), un registro por día hábil publicado. */
export const exchangeRates = mysqlTable("exchange_rates", {
  day: date("day", { mode: "string" }).primaryKey(),
  buy: decimal("buy", { precision: 10, scale: 4, mode: "number" }).notNull(),
  sell: decimal("sell", { precision: 10, scale: 4, mode: "number" }).notNull(),
  fetchedAt: datetime("fetched_at", { mode: "date" }).notNull().default(sql`CURRENT_TIMESTAMP`),
});

/** Padrón público de contribuyentes de la DGII (DGII_RNC.zip), para autocompletar clientes y proveedores. */
export const dgiiRnc = mysqlTable(
  "dgii_rnc",
  {
    rnc: varchar("rnc", { length: 11 }).primaryKey(),
    name: varchar("name", { length: 255 }).notNull(),
    commercialName: varchar("commercial_name", { length: 255 }),
    activity: varchar("activity", { length: 160 }),
    startDate: varchar("start_date", { length: 10 }),
    status: varchar("status", { length: 30 }),
    regime: varchar("regime", { length: 30 }),
  },
  (t) => [index("dgii_rnc_name_idx").on(t.name)],
);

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
    /** Día de la tasa del Banco Central usada; null = tasa escrita a mano (o factura en pesos). */
    exchangeRateDate: date("exchange_rate_date", { mode: "string" }),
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

// ═══════════════════════════ FASE 3 ═══════════════════════════════

// ─── IA 360 (con las suscripciones del usuario vía CLIs) ──────────
export const AI_PROVIDERS = ["claude", "codex", "gemini"] as const;
export type AiProvider = (typeof AI_PROVIDERS)[number];

export const aiConversations = mysqlTable(
  "ai_conversations",
  {
    id: id().primaryKey(),
    userId: id("user_id").notNull(),
    title: varchar("title", { length: 200 }).notNull(),
    provider: mysqlEnum("provider", AI_PROVIDERS).notNull().default("claude"),
    model: varchar("model", { length: 80 }),
    projectId: varchar("project_id", { length: 26 }),
    /** Añadir al contexto el resumen de Matrix (proyectos, tareas, cobros, alertas…). */
    useContext: boolean("use_context").notNull().default(true),
    pinned: boolean("pinned").notNull().default(false),
    /** Marcada a mano como no leída (se limpia al abrirla). */
    unread: boolean("unread").notNull().default(false),
    /** Sección propia de la barra lateral ("Clientes", "Ideas"…); null = Recientes. */
    section: varchar("section", { length: 60 }),
    archivedAt: datetime("archived_at", { mode: "date" }),
    /** De dónde viene: chat de Matrix o importado de la exportación de claude.ai, ChatGPT o Gemini. */
    source: mysqlEnum("source", ["matrix", "claude_ai", "chatgpt", "gemini"]).notNull().default("matrix"),
    externalId: varchar("external_id", { length: 80 }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("ai_conv_user_idx").on(t.userId, t.updatedAt), uniqueIndex("ai_conv_ext_uq").on(t.userId, t.externalId)],
);

export const aiMessages = mysqlTable(
  "ai_messages",
  {
    id: id().primaryKey(),
    conversationId: id("conversation_id").notNull(),
    role: mysqlEnum("role", ["user", "assistant"]).notNull(),
    content: mediumtext("content").notNull(),
    provider: mysqlEnum("provider", AI_PROVIDERS),
    model: varchar("model", { length: 80 }),
    inputTokens: int("input_tokens"),
    outputTokens: int("output_tokens"),
    /** Coste equivalente que informa la CLI (con suscripción no se cobra aparte). */
    costUsd: decimal("cost_usd", { precision: 10, scale: 4, mode: "number" }),
    durationMs: int("duration_ms"),
    error: varchar("error", { length: 500 }),
    /** Valoración de la respuesta (👍/👎) con motivos y comentario. */
    rating: mysqlEnum("rating", ["up", "down"]),
    feedback: varchar("feedback", { length: 600 }),
    createdAt: createdAt(),
  },
  (t) => [index("ai_msg_conv_idx").on(t.conversationId, t.createdAt), index("ai_msg_created_idx").on(t.createdAt)],
);

export const aiPrompts = mysqlTable("ai_prompts", {
  id: id().primaryKey(),
  userId: id("user_id").notNull(),
  title: varchar("title", { length: 120 }).notNull(),
  body: text("body").notNull(),
  createdAt: createdAt(),
});

// ─── Desarrollo: API de Matrix, webhooks, receptor de pruebas, librería ─
export const API_SCOPES = ["read", "write"] as const;
export const apiKeys = mysqlTable(
  "api_keys",
  {
    id: id().primaryKey(),
    userId: id("user_id").notNull(),
    name: varchar("name", { length: 120 }).notNull(),
    /** Primeros caracteres para reconocerla (mx_live_abcd…). */
    prefix: varchar("prefix", { length: 16 }).notNull(),
    keyHash: varchar("key_hash", { length: 64 }).notNull(),
    scope: mysqlEnum("scope", API_SCOPES).notNull().default("read"),
    projectId: varchar("project_id", { length: 26 }),
    lastUsedAt: datetime("last_used_at", { mode: "date" }),
    revokedAt: datetime("revoked_at", { mode: "date" }),
    expiresAt: datetime("expires_at", { mode: "date" }),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("api_keys_hash_uq").on(t.keyHash)],
);

export const webhooks = mysqlTable("webhooks", {
  id: id().primaryKey(),
  name: varchar("name", { length: 120 }).notNull(),
  url: varchar("url", { length: 500 }).notNull(),
  /** Eventos (verbos del registro de actividad) o "*" para todos. */
  events: json("events").$type<string[]>().notNull(),
  /** Secreto para firmar (HMAC-SHA256), cifrado. */
  secret: text("secret").notNull(),
  projectId: varchar("project_id", { length: 26 }),
  enabled: boolean("enabled").notNull().default(true),
  failures: int("failures").notNull().default(0),
  lastDeliveryAt: datetime("last_delivery_at", { mode: "date" }),
  createdAt: createdAt(),
});

export const webhookDeliveries = mysqlTable(
  "webhook_deliveries",
  {
    id: bigint("id", { mode: "number", unsigned: true }).autoincrement().primaryKey(),
    webhookId: id("webhook_id").notNull(),
    event: varchar("event", { length: 60 }).notNull(),
    payload: json("payload").$type<Record<string, unknown>>().notNull(),
    statusCode: int("status_code"),
    ok: boolean("ok").notNull().default(false),
    attempts: int("attempts").notNull().default(0),
    response: varchar("response", { length: 1000 }),
    durationMs: int("duration_ms"),
    nextAttemptAt: datetime("next_attempt_at", { mode: "date" }),
    createdAt: createdAt(),
  },
  (t) => [index("deliveries_hook_idx").on(t.webhookId, t.createdAt), index("deliveries_retry_idx").on(t.ok, t.nextAttemptAt)],
);

/** Receptores de prueba: URLs que guardan todo lo que les llega. */
export const hookBins = mysqlTable(
  "hook_bins",
  {
    id: id().primaryKey(),
    name: varchar("name", { length: 120 }).notNull(),
    token: varchar("token", { length: 40 }).notNull(),
    responseStatus: int("response_status").notNull().default(200),
    responseBody: text("response_body"),
    createdBy: id("created_by").notNull(),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("hook_bins_token_uq").on(t.token)],
);

export const hookRequests = mysqlTable(
  "hook_requests",
  {
    id: bigint("id", { mode: "number", unsigned: true }).autoincrement().primaryKey(),
    binId: id("bin_id").notNull(),
    method: varchar("method", { length: 10 }).notNull(),
    path: varchar("path", { length: 500 }).notNull(),
    query: text("query"),
    headers: json("headers").$type<Record<string, string>>().notNull(),
    body: mediumtext("body"),
    ip: varchar("ip", { length: 64 }),
    createdAt: createdAt(),
  },
  (t) => [index("hook_requests_bin_idx").on(t.binId, t.id)],
);

export const apiLibrary = mysqlTable("api_library", {
  id: id().primaryKey(),
  name: varchar("name", { length: 120 }).notNull(),
  category: varchar("category", { length: 60 }),
  baseUrl: varchar("base_url", { length: 300 }),
  docsUrl: varchar("docs_url", { length: 300 }),
  dashboardUrl: varchar("dashboard_url", { length: 300 }),
  authType: varchar("auth_type", { length: 40 }),
  /** Credencial en el Vault. */
  vaultItemId: varchar("vault_item_id", { length: 26 }),
  projectId: varchar("project_id", { length: 26 }),
  notes: text("notes"),
  createdAt: createdAt(),
});

// ─── Finanzas ──────────────────────────────────────────────────────
export const financeEntries = mysqlTable(
  "finance_entries",
  {
    id: id().primaryKey(),
    kind: mysqlEnum("kind", ["income", "expense"]).notNull(),
    date: date("date", { mode: "string" }).notNull(),
    description: varchar("description", { length: 300 }).notNull(),
    category: varchar("category", { length: 60 }).notNull(),
    amount: money("amount"),
    currency: mysqlEnum("currency", ["DOP", "USD"]).notNull().default("DOP"),
    exchangeRate: decimal("exchange_rate", { precision: 10, scale: 4, mode: "number" }).notNull().default(1),
    /** Gastos con comprobante (para el 606). */
    supplierName: varchar("supplier_name", { length: 150 }),
    supplierRnc: varchar("supplier_rnc", { length: 11 }),
    ncf: varchar("ncf", { length: 19 }),
    itbis: money("itbis"),
    /** Tipo de bienes y servicios del 606 (01–11). */
    expenseType: varchar("expense_type", { length: 2 }),
    paymentMethod: varchar("payment_method", { length: 2 }),
    projectId: varchar("project_id", { length: 26 }),
    /** Negocio (cuenta en impuestos) o personal/hogar, aunque salga de la misma cuenta. */
    scope: mysqlEnum("scope", ["business", "personal"]).notNull().default("business"),
    /** Cuenta o tarjeta de donde salió o a la que entró. */
    accountId: varchar("account_id", { length: 26 }),
    /** Quién lo ganó o gastó (p. ej. la pareja), para el presupuesto de la casa. */
    person: varchar("person", { length: 60 }),
    /** Factura o recibo escaneado (en Archivos). */
    receiptFileId: varchar("receipt_file_id", { length: 26 }),
    notes: text("notes"),
    createdBy: id("created_by").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("finance_date_idx").on(t.date), index("finance_kind_idx").on(t.kind, t.date), index("finance_scope_idx").on(t.scope, t.date)],
);

/** Cuentas, tarjetas y efectivo (de la casa y del negocio). */
export const financeAccounts = mysqlTable("finance_accounts", {
  id: id().primaryKey(),
  name: varchar("name", { length: 80 }).notNull(),
  kind: mysqlEnum("kind", ["bank", "credit", "debit", "cash", "wallet"]).notNull().default("bank"),
  institution: varchar("institution", { length: 80 }),
  last4: varchar("last4", { length: 4 }),
  /** Quién la usa: negocio, hogar o ambos. */
  scope: mysqlEnum("scope", ["business", "personal", "shared"]).notNull().default("shared"),
  owner: varchar("owner", { length: 60 }),
  currency: mysqlEnum("currency", ["DOP", "USD"]).notNull().default("DOP"),
  /** Saldo de partida (el actual = partida + movimientos ligados). */
  openingBalance: money("opening_balance"),
  creditLimit: decimal("credit_limit", { precision: 14, scale: 2, mode: "number" }),
  closingDay: int("closing_day"),
  dueDay: int("due_day"),
  color: varchar("color", { length: 16 }).notNull().default("#1e293b"),
  /** false: tarjeta solo guardada (no sale en gastos, saldos ni reportes). */
  tracksMoney: boolean("tracks_money").notNull().default(true),
  /** Red de la tarjeta (visa, mastercard, amex…), visible sin desbloquear. */
  network: varchar("network", { length: 20 }),
  /** Datos completos de la tarjeta (número, titular, vencimiento, CVV…) cifrados con seal(). Solo se ven con 2FA. */
  cardSecret: text("card_secret"),
  cardRevealedAt: datetime("card_revealed_at", { mode: "date" }),
  archived: boolean("archived").notNull().default(false),
  createdAt: createdAt(),
});

/** Gastos que se repiten (alquiler, hosting, internet…). Cada vez que toca, generan un «por pagar». */
export const recurringExpenses = mysqlTable("recurring_expenses", {
  id: id().primaryKey(),
  description: varchar("description", { length: 300 }).notNull(),
  category: varchar("category", { length: 60 }).notNull(),
  amount: money("amount"),
  currency: mysqlEnum("currency", ["DOP", "USD"]).notNull().default("DOP"),
  scope: mysqlEnum("scope", ["business", "personal"]).notNull().default("business"),
  supplierName: varchar("supplier_name", { length: 150 }),
  supplierRnc: varchar("supplier_rnc", { length: 11 }),
  expenseType: varchar("expense_type", { length: 2 }),
  accountId: varchar("account_id", { length: 26 }),
  projectId: varchar("project_id", { length: 26 }),
  frequency: mysqlEnum("frequency", ["weekly", "biweekly", "monthly", "quarterly", "yearly"]).notNull().default("monthly"),
  /** Primera fecha de pago: fija el día (del mes o de la semana) de las siguientes. */
  startDate: date("start_date", { mode: "string" }).notNull(),
  /** Próxima fecha que aún no se ha generado como «por pagar». */
  nextDue: date("next_due", { mode: "string" }).notNull(),
  endDate: date("end_date", { mode: "string" }),
  /** Con cuántos días de anticipación aparece en «por pagar». */
  leadDays: int("lead_days").notNull().default(5),
  active: boolean("active").notNull().default(true),
  notes: text("notes"),
  createdBy: id("created_by").notNull(),
  createdAt: createdAt(),
});
export type RecurringExpense = typeof recurringExpenses.$inferSelect;

/** Cuentas por pagar: facturas cargadas y cuotas de gastos recurrentes. Al marcarlas pagadas se crea el gasto. */
export const payables = mysqlTable(
  "payables",
  {
    id: id().primaryKey(),
    source: mysqlEnum("source", ["bill", "recurring"]).notNull().default("bill"),
    recurringId: varchar("recurring_id", { length: 26 }),
    description: varchar("description", { length: 300 }).notNull(),
    category: varchar("category", { length: 60 }).notNull(),
    amount: money("amount"),
    currency: mysqlEnum("currency", ["DOP", "USD"]).notNull().default("DOP"),
    scope: mysqlEnum("scope", ["business", "personal"]).notNull().default("business"),
    supplierName: varchar("supplier_name", { length: 150 }),
    supplierRnc: varchar("supplier_rnc", { length: 11 }),
    ncf: varchar("ncf", { length: 19 }),
    itbis: money("itbis"),
    expenseType: varchar("expense_type", { length: 2 }),
    projectId: varchar("project_id", { length: 26 }),
    /** Cuenta con la que se piensa pagar (se puede cambiar al pagar). */
    accountId: varchar("account_id", { length: 26 }),
    issueDate: date("issue_date", { mode: "string" }),
    dueDate: date("due_date", { mode: "string" }).notNull(),
    status: mysqlEnum("status", ["pending", "paid", "skipped"]).notNull().default("pending"),
    paidAt: date("paid_at", { mode: "string" }),
    /** Gasto creado en Ingresos y gastos al pagarla. */
    paidEntryId: varchar("paid_entry_id", { length: 26 }),
    receiptFileId: varchar("receipt_file_id", { length: 26 }),
    notes: text("notes"),
    createdBy: id("created_by").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("payables_status_due").on(t.status, t.dueDate), uniqueIndex("payables_recurring_due").on(t.recurringId, t.dueDate)],
);
export type Payable = typeof payables.$inferSelect;

/** Movimientos entre cuentas propias (no son gasto ni ingreso). */
export const financeTransfers = mysqlTable(
  "finance_transfers",
  {
    id: id().primaryKey(),
    fromAccountId: varchar("from_account_id", { length: 26 }).notNull(),
    toAccountId: varchar("to_account_id", { length: 26 }).notNull(),
    amount: money("amount"),
    /** Si las monedas difieren, lo que llegó a la cuenta destino. */
    amountTo: decimal("amount_to", { precision: 14, scale: 2, mode: "number" }),
    date: date("date", { mode: "string" }).notNull(),
    note: varchar("note", { length: 200 }),
    createdBy: id("created_by").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("transfer_date_idx").on(t.date)],
);

/** Variables de entorno: una biblioteca común; cada una puede estar disponible en varios proyectos. */
export const envVariables = mysqlTable(
  "env_variables",
  {
    id: id().primaryKey(),
    key: varchar("key", { length: 120 }).notNull(),
    /** Valor cifrado con seal(). */
    value: text("value").notNull(),
    environments: json("environments").$type<("development" | "preview" | "production")[]>().notNull(),
    sensitive: boolean("sensitive").notNull().default(true),
    note: varchar("note", { length: 300 }),
    /** Proyectos que tienen acceso (vacío = solo en la biblioteca). */
    projectIds: json("project_ids").$type<string[]>().notNull(),
    updatedBy: varchar("updated_by", { length: 26 }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("env_key_idx").on(t.key)],
);

export const goals = mysqlTable("goals", {
  id: id().primaryKey(),
  name: varchar("name", { length: 160 }).notNull(),
  /** income_month: ingresos del mes; income_year; savings (manual); custom (manual). */
  metric: mysqlEnum("metric", ["income_month", "income_year", "billing_month", "custom"]).notNull().default("custom"),
  target: money("target"),
  current: money("current"),
  dueDate: date("due_date", { mode: "string" }),
  createdAt: createdAt(),
});

// ─── Reservas ──────────────────────────────────────────────────────
export const bookingTypes = mysqlTable(
  "booking_types",
  {
    id: id().primaryKey(),
    slug: varchar("slug", { length: 80 }).notNull(),
    name: varchar("name", { length: 120 }).notNull(),
    description: text("description"),
    durationMin: int("duration_min").notNull().default(30),
    bufferMin: int("buffer_min").notNull().default(10),
    minNoticeHours: int("min_notice_hours").notNull().default(4),
    maxDaysAhead: int("max_days_ahead").notNull().default(30),
    /** Ventanas por día de la semana (0=lunes): [{day, start:"09:00", end:"17:00"}]. */
    availability: json("availability").$type<{ day: number; start: string; end: string }[]>().notNull(),
    location: varchar("location", { length: 255 }),
    color: varchar("color", { length: 16 }).notNull().default("#22c55e"),
    /** Calendario de Google donde se crea la cita y del que se leen los huecos ocupados. */
    integrationId: varchar("integration_id", { length: 26 }),
    /** Crear una videollamada de Google Meet para cada cita (necesita un calendario de Google). */
    meet: boolean("meet").notNull().default(true),
    ownerId: id("owner_id").notNull(),
    active: boolean("active").notNull().default(true),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("booking_types_slug_uq").on(t.slug)],
);

export const bookings = mysqlTable(
  "bookings",
  {
    id: id().primaryKey(),
    typeId: id("type_id").notNull(),
    name: varchar("name", { length: 120 }).notNull(),
    email: varchar("email", { length: 255 }).notNull(),
    phone: varchar("phone", { length: 40 }),
    notes: text("notes"),
    startsAt: datetime("starts_at", { mode: "date" }).notNull(),
    endsAt: datetime("ends_at", { mode: "date" }).notNull(),
    status: mysqlEnum("status", ["confirmed", "cancelled"]).notNull().default("confirmed"),
    /** Token para que el invitado cancele desde su correo. */
    cancelToken: varchar("cancel_token", { length: 40 }).notNull(),
    googleEventId: varchar("google_event_id", { length: 200 }),
    /** Enlace de Google Meet de la cita (si se creó). */
    meetUrl: varchar("meet_url", { length: 300 }),
    createdAt: createdAt(),
  },
  (t) => [index("bookings_time_idx").on(t.startsAt), uniqueIndex("bookings_cancel_uq").on(t.cancelToken)],
);

// ─── Archivos de proyecto ─────────────────────────────────────────
export const files = mysqlTable(
  "files",
  {
    id: id().primaryKey(),
    projectId: varchar("project_id", { length: 26 }),
    folder: varchar("folder", { length: 200 }).notNull().default(""),
    name: varchar("name", { length: 255 }).notNull(),
    mimeType: varchar("mime_type", { length: 120 }).notNull(),
    size: bigint("size", { mode: "number" }).notNull(),
    /** Ruta en disco relativa a MATRIX_FILES_DIR. */
    storageKey: varchar("storage_key", { length: 300 }).notNull(),
    sha256: varchar("sha256", { length: 64 }).notNull(),
    uploadedBy: id("uploaded_by").notNull(),
    /** Si lo subió el cliente desde un enlace de solicitud de documentos. */
    requestId: varchar("request_id", { length: 26 }),
    /** Documento de la solicitud al que corresponde (vacío: «otros documentos»). */
    requestItem: varchar("request_item", { length: 200 }),
    createdAt: createdAt(),
  },
  (t) => [index("files_project_idx").on(t.projectId, t.folder), index("files_request_idx").on(t.requestId)],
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
export type AiConversation = typeof aiConversations.$inferSelect;
export type AiMessage = typeof aiMessages.$inferSelect;
export type FinanceEntry = typeof financeEntries.$inferSelect;
export type BookingType = typeof bookingTypes.$inferSelect;
export type FileRow = typeof files.$inferSelect;

// ─── Fase 4: Mercado ──────────────────────────────────────────────
/** stock y etf por Twelve Data; crypto por CoinGecko (id: bitcoin); forex como USD/DOP. */
export const MARKET_KINDS = ["stock", "etf", "crypto", "forex", "future"] as const;
export type MarketKind = (typeof MARKET_KINDS)[number];

export const marketWatchlist = mysqlTable(
  "market_watchlist",
  {
    id: id().primaryKey(),
    userId: id("user_id").notNull(),
    symbol: varchar("symbol", { length: 40 }).notNull(),
    kind: mysqlEnum("kind", MARKET_KINDS).notNull().default("stock"),
    name: varchar("name", { length: 120 }),
    position: int("position").notNull().default(0),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("market_watch_uq").on(t.userId, t.kind, t.symbol)],
);

export const marketHoldings = mysqlTable("market_holdings", {
  id: id().primaryKey(),
  userId: id("user_id").notNull(),
  symbol: varchar("symbol", { length: 40 }).notNull(),
  kind: mysqlEnum("kind", MARKET_KINDS).notNull().default("stock"),
  name: varchar("name", { length: 120 }),
  quantity: decimal("quantity", { precision: 20, scale: 8, mode: "number" }).notNull(),
  avgCost: decimal("avg_cost", { precision: 18, scale: 6, mode: "number" }).notNull(),
  currency: varchar("currency", { length: 3 }).notNull().default("USD"),
  account: varchar("account", { length: 80 }),
  notes: varchar("notes", { length: 500 }),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const marketAlerts = mysqlTable("market_alerts", {
  id: id().primaryKey(),
  userId: id("user_id").notNull(),
  symbol: varchar("symbol", { length: 40 }).notNull(),
  kind: mysqlEnum("kind", MARKET_KINDS).notNull().default("stock"),
  op: mysqlEnum("op", ["above", "below"]).notNull(),
  price: decimal("price", { precision: 18, scale: 6, mode: "number" }).notNull(),
  note: varchar("note", { length: 200 }),
  active: boolean("active").notNull().default(true),
  triggeredAt: datetime("triggered_at", { mode: "date" }),
  createdAt: createdAt(),
});
export type MarketHolding = typeof marketHoldings.$inferSelect;

/* ─── Legal: plantillas, documentos y firma electrónica simple ─────────────── */

/** Pregunta del cuestionario de una plantilla. `source` la llena sola desde el cliente, el proyecto o Matrix. */
export type LegalField = {
  key: string;
  label: string;
  type: "text" | "textarea" | "number" | "money" | "date" | "select" | "email";
  step: string;
  required?: boolean;
  help?: string;
  options?: string[];
  default?: string;
  source?: string;
};

/** Solicitud de documentos al cliente: enlace público (único, vence) donde los sube a los Archivos del proyecto. */
export const fileRequests = mysqlTable(
  "file_requests",
  {
    id: id().primaryKey(),
    projectId: id("project_id").notNull(),
    title: varchar("title", { length: 200 }).notNull(),
    message: text("message"),
    /** Documentos pedidos, uno por línea. */
    items: json("items").$type<string[]>().notNull(),
    recipientName: varchar("recipient_name", { length: 150 }),
    recipientEmail: varchar("recipient_email", { length: 255 }),
    /** Carpeta de Archivos donde caen los documentos. */
    folder: varchar("folder", { length: 200 }).notNull(),
    tokenHash: varchar("token_hash", { length: 64 }).notNull(),
    /** El token cifrado, para volver a copiar el enlace desde Matrix. */
    tokenSealed: text("token_sealed").notNull(),
    status: mysqlEnum("status", ["open", "completed", "closed"]).notNull().default("open"),
    expiresAt: datetime("expires_at", { mode: "date" }).notNull(),
    createdBy: id("created_by").notNull(),
    sentAt: datetime("sent_at", { mode: "date" }),
    viewedAt: datetime("viewed_at", { mode: "date" }),
    lastUploadAt: datetime("last_upload_at", { mode: "date" }),
    completedAt: datetime("completed_at", { mode: "date" }),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("file_requests_token").on(t.tokenHash), index("file_requests_project").on(t.projectId)],
);
export type FileRequest = typeof fileRequests.$inferSelect;

export const legalTemplates = mysqlTable("legal_templates", {
  id: id().primaryKey(),
  name: varchar("name", { length: 150 }).notNull(),
  description: varchar("description", { length: 500 }),
  /** Texto del contrato en Markdown con {{campos}}. */
  body: text("body").notNull(),
  fields: json("fields").$type<LegalField[]>().notNull(),
  demo: boolean("demo").notNull().default(false),
  active: boolean("active").notNull().default(true),
  createdBy: id("created_by"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const legalDocuments = mysqlTable(
  "legal_documents",
  {
    id: id().primaryKey(),
    number: int("number").notNull(),
    templateId: id("template_id"),
    projectId: id("project_id"),
    clientId: id("client_id"),
    title: varchar("title", { length: 200 }).notNull(),
    data: json("data").$type<Record<string, string>>().notNull(),
    /** Texto final (Markdown) ya con los datos. Se congela al enviarlo a firmar. */
    body: text("body").notNull(),
    status: mysqlEnum("status", ["draft", "sent", "signed", "void"]).notNull().default("draft"),
    signerName: varchar("signer_name", { length: 150 }),
    signerEmail: varchar("signer_email", { length: 255 }),
    signerPhone: varchar("signer_phone", { length: 40 }),
    /** PDF enviado a firmar y su SHA-256: lo que el cliente ve es exactamente esto. */
    pdfKey: varchar("pdf_key", { length: 255 }),
    pdfHash: varchar("pdf_hash", { length: 64 }),
    /** PDF final: el contrato aceptado más la hoja de evidencia de la aceptación, con su SHA-256. */
    signedPdfKey: varchar("signed_pdf_key", { length: 255 }),
    signedPdfHash: varchar("signed_pdf_hash", { length: 64 }),
    /** El PDF final lleva la firma digital de EL PROVEEDOR (su certificado .p12); EL CLIENTE acepta con código. */
    sealed: boolean("sealed").notNull().default(false),
    sentAt: datetime("sent_at", { mode: "date" }),
    expiresAt: datetime("expires_at", { mode: "date" }),
    signedAt: datetime("signed_at", { mode: "date" }),
    voidedAt: datetime("voided_at", { mode: "date" }),
    createdBy: id("created_by").notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("legal_documents_number").on(t.number), index("legal_documents_project").on(t.projectId), index("legal_documents_client").on(t.clientId)],
);

/** Un enlace de firma: token y código de un solo uso guardados solo como hash. */
export const legalSignatures = mysqlTable(
  "legal_signatures",
  {
    id: id().primaryKey(),
    documentId: id("document_id").notNull(),
    tokenHash: varchar("token_hash", { length: 64 }).notNull(),
    email: varchar("email", { length: 255 }).notNull(),
    otpHash: varchar("otp_hash", { length: 64 }),
    otpExpiresAt: datetime("otp_expires_at", { mode: "date" }),
    otpAttempts: int("otp_attempts").notNull().default(0),
    otpSends: int("otp_sends").notNull().default(0),
    verifiedAt: datetime("verified_at", { mode: "date" }),
    signedAt: datetime("signed_at", { mode: "date" }),
    signedName: varchar("signed_name", { length: 150 }),
    ip: varchar("ip", { length: 64 }),
    userAgent: varchar("user_agent", { length: 400 }),
    acceptedText: text("accepted_text"),
    documentHash: varchar("document_hash", { length: 64 }),
    expiresAt: datetime("expires_at", { mode: "date" }).notNull(),
    revokedAt: datetime("revoked_at", { mode: "date" }),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("legal_signatures_token").on(t.tokenHash), index("legal_signatures_document").on(t.documentId)],
);

/** Bitácora de evidencia de cada documento (no se edita ni se borra). */
export const legalEvents = mysqlTable(
  "legal_events",
  {
    id: id().primaryKey(),
    documentId: id("document_id").notNull(),
    kind: varchar("kind", { length: 40 }).notNull(),
    detail: varchar("detail", { length: 500 }),
    ip: varchar("ip", { length: 64 }),
    userAgent: varchar("user_agent", { length: 400 }),
    at: datetime("at", { mode: "date", fsp: 3 }).notNull().default(sql`CURRENT_TIMESTAMP(3)`),
  },
  (t) => [index("legal_events_document").on(t.documentId, t.at)],
);
export type LegalTemplate = typeof legalTemplates.$inferSelect;
export type LegalDocument = typeof legalDocuments.$inferSelect;
export type LegalSignature = typeof legalSignatures.$inferSelect;

// ─── Instagram ─────────────────────────────────────────────────────
export const IG_STEPS = ["question", "name", "whatsapp", "done", "human", "stopped"] as const;

/** Persona que escribió o comentó una palabra clave. El id es el que Instagram da para esta cuenta (IGSID). */
export const igContacts = mysqlTable(
  "ig_contacts",
  {
    id: varchar("id", { length: 64 }).primaryKey(),
    username: varchar("username", { length: 80 }),
    keyword: varchar("keyword", { length: 20 }),
    /** question/name/whatsapp: el agente espera esa respuesta. human: la lleva Julio. stopped: pidió no recibir más. */
    step: mysqlEnum("step", IG_STEPS).notNull().default("human"),
    /** Respuestas no válidas seguidas en el paso actual. */
    retries: int("retries").notNull().default(0),
    answer: text("answer"),
    name: varchar("name", { length: 120 }),
    whatsapp: varchar("whatsapp", { length: 20 }),
    lastInboundAt: datetime("last_inbound_at", { mode: "date" }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("ig_contacts_updated_idx").on(t.updatedAt)],
);
export type IgContact = typeof igContacts.$inferSelect;

export const igMessages = mysqlTable(
  "ig_messages",
  {
    id: id().primaryKey(),
    contactId: varchar("contact_id", { length: 64 }),
    direction: mysqlEnum("direction", ["in", "out"]).notNull(),
    kind: mysqlEnum("kind", ["comment", "dm"]).notNull(),
    text: text("text").notNull(),
    /** Id del mensaje o comentario en Instagram: evita procesar dos veces el mismo aviso. */
    externalId: varchar("external_id", { length: 255 }),
    error: varchar("error", { length: 500 }),
    createdAt: datetime("created_at", { mode: "date", fsp: 3 }).notNull().default(sql`CURRENT_TIMESTAMP(3)`),
  },
  (t) => [uniqueIndex("ig_messages_external_uq").on(t.externalId), index("ig_messages_contact_idx").on(t.contactId, t.createdAt)],
);
