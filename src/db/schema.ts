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

export type User = typeof users.$inferSelect;
export type Session = typeof sessions.$inferSelect;
export type Project = typeof projects.$inferSelect;
export type Task = typeof tasks.$inferSelect;
export type VaultItem = typeof vaultItems.$inferSelect;
export type Activity = typeof activityLog.$inferSelect;
