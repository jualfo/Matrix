import type { Role } from "@/db/schema";

/** Permisos de Matrix. Cada acción del servidor comprueba el suyo. */
export const PERMISSIONS = {
  "projects.view": ["owner", "admin", "editor", "viewer"],
  "projects.edit": ["owner", "admin", "editor"],
  "projects.delete": ["owner", "admin"],
  "tasks.edit": ["owner", "admin", "editor"],
  "vault.use": ["owner", "admin"],
  "activity.view": ["owner", "admin", "editor", "viewer"],
  "settings.workspace": ["owner", "admin"],
  "users.manage": ["owner"],
  "infra.view": ["owner", "admin", "editor"],
  "infra.manage": ["owner", "admin"],
  "infra.terminal": ["owner", "admin"],
  "github.use": ["owner", "admin", "editor"],
  "billing.view": ["owner", "admin"],
  "billing.manage": ["owner", "admin"],
  "billing.ecf": ["owner"],
  "legal.view": ["owner", "admin"],
  "legal.manage": ["owner", "admin"],
} as const satisfies Record<string, readonly Role[]>;

export type Permission = keyof typeof PERMISSIONS;

export function can(role: Role, permission: Permission): boolean {
  return (PERMISSIONS[permission] as readonly Role[]).includes(role);
}

export const ROLE_LABELS: Record<Role, string> = {
  owner: "Owner",
  admin: "Admin",
  editor: "Editor",
  viewer: "Lectura",
};
