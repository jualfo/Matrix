import { mcpGet, mcpPost } from "@/lib/mcp/server";

export const dynamic = "force-dynamic";

/**
 * MCP con «Authorization: Bearer mx_…» (Claude Code, clientes que permiten cabeceras)
 * o con «?key=mx_…» (conectores personalizados de claude.ai). La llave va en la consulta y no en la ruta
 * porque el registro de accesos del servidor guarda la ruta pero no la consulta.
 */
export async function POST(req: Request) {
  const auth = req.headers.get("authorization") ?? "";
  return mcpPost(req, auth.startsWith("Bearer ") ? auth.slice(7).trim() : (new URL(req.url).searchParams.get("key") ?? ""));
}
export const GET = mcpGet;
