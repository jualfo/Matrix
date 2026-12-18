import "server-only";
import { z } from "zod";

const schema = z.object({
  APP_URL: z.string().url().default("http://localhost:3000"),
  DATABASE_URL: z.string().min(1, "Falta DATABASE_URL"),
  MATRIX_MASTER_KEY: z
    .string()
    .refine((v) => Buffer.from(v, "base64").length === 32, "MATRIX_MASTER_KEY debe ser 32 bytes en base64 (npm run key:generate)"),
  MATRIX_ALLOWED_EMAILS: z.string().default(""),
  /** Código de instalación: se pide para crear una cuenta con correo y contraseña. Vacío = registro cerrado. */
  MATRIX_SETUP_CODE: z.string().optional(),
  GOOGLE_CLIENT_ID: z.string().optional(),
  SPOTIFY_CLIENT_ID: z.string().optional(),
  SPOTIFY_CLIENT_SECRET: z.string().optional(),
  GOOGLE_CLIENT_SECRET: z.string().optional(),
  GITHUB_CLIENT_ID: z.string().optional(),
  GITHUB_CLIENT_SECRET: z.string().optional(),
  /** Fase 2 */
  CRON_SECRET: z.string().min(24, "CRON_SECRET debe tener al menos 24 caracteres").optional(),
  TERMINAL_WS_URL: z.string().optional(),
  ALERT_EMAIL: z.string().email().optional(),
  ALERT_WEBHOOK_URL: z.string().url().optional(),
  /** Fase 3 */
  MATRIX_FILES_DIR: z.string().default("./storage/files"),
  MATRIX_MAX_UPLOAD_MB: z.coerce.number().int().min(1).max(2048).default(100),
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
});

type Env = z.infer<typeof schema>;

let cached: Env | null = null;

/** Lee y valida las variables de entorno la primera vez que se piden. */
export function env(): Env {
  if (cached) return cached;
  const parsed = schema.safeParse(process.env);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `· ${i.path.join(".")}: ${i.message}`).join("\n");
    throw new Error(`Configuración de Matrix incompleta:\n${issues}`);
  }
  cached = parsed.data;
  return cached;
}

export function allowedEmails(): string[] {
  return env()
    .MATRIX_ALLOWED_EMAILS.split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

export function isProduction() {
  return process.env.NODE_ENV === "production";
}
