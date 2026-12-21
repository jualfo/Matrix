"use client";
import { ApiKeys, type ApiKeyRow } from "@/components/arc/blocks/api-keys/api-keys";
import { createApiKeyFromBlock, revokeApiKeyById } from "@/lib/actions/dev";

export function ApiKeysPanel({ keys, projects }: { keys: ApiKeyRow[]; projects: { id: string; name: string }[] }) {
  return <ApiKeys keys={keys} projects={projects} onCreate={createApiKeyFromBlock} onRevoke={revokeApiKeyById} />;
}
