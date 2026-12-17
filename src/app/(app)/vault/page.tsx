import { and, asc, eq, ne, type SQL } from "drizzle-orm";
import { KeyRound } from "lucide-react";
import { db, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { can } from "@/lib/auth/permissions";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/empty";
import { VaultList } from "@/components/vault/vault-list";
import { NewVaultItem } from "@/components/vault/new-vault-item";
import { VAULT_KINDS, type VaultKind } from "@/db/schema";

export const metadata = { title: "Vault" };

export default async function VaultPage({ searchParams }: { searchParams: Promise<{ tipo?: string }> }) {
  const { user } = await requireUser();
  if (!can(user.role, "vault.use")) {
    return <EmptyState icon={KeyRound} title="Sin acceso al Vault" description="Solo el Owner y los Admin pueden usar el Vault." />;
  }
  const { tipo } = await searchParams;
  const kind = VAULT_KINDS.includes(tipo as VaultKind) ? (tipo as VaultKind) : undefined;
  const conds: SQL[] = [eq(schema.vaultItems.ownerId, user.id)];
  if (kind) conds.push(eq(schema.vaultItems.kind, kind));
  const d = db();
  const [items, projects] = await Promise.all([
    d
      .select({
        id: schema.vaultItems.id,
        kind: schema.vaultItems.kind,
        name: schema.vaultItems.name,
        username: schema.vaultItems.username,
        url: schema.vaultItems.url,
        tags: schema.vaultItems.tags,
        hasNotes: schema.vaultItems.notes,
        lastRevealedAt: schema.vaultItems.lastRevealedAt,
        updatedAt: schema.vaultItems.updatedAt,
        projectName: schema.projects.name,
        projectColor: schema.projects.color,
      })
      .from(schema.vaultItems)
      .leftJoin(schema.projects, eq(schema.vaultItems.projectId, schema.projects.id))
      .where(and(...conds))
      .orderBy(asc(schema.vaultItems.name)),
    d
      .select({ id: schema.projects.id, name: schema.projects.name })
      .from(schema.projects)
      .where(ne(schema.projects.status, "archived"))
      .orderBy(asc(schema.projects.name)),
  ]);

  return (
    <>
      <PageHeader
        title="Vault"
        description="Accesos cifrados con AES-256-GCM. Ver o borrar un secreto pide tu código 2FA y queda registrado."
        actions={<NewVaultItem projects={projects} defaultKind={kind} />}
      />
      {items.length === 0 ? (
        <EmptyState icon={KeyRound} title="El Vault está vacío" description="Guarda aquí contraseñas, accesos a servidores, API keys y llaves SSH." />
      ) : (
        <VaultList items={items.map((i) => ({ ...i, hasNotes: !!i.hasNotes }))} />
      )}
    </>
  );
}
