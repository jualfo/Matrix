import { mcpGet, mcpPost } from "@/lib/mcp/server";

export const dynamic = "force-dynamic";

/** MCP con «Authorization: Bearer mx_…» (Claude Code, clientes que permiten cabeceras). */
export async function POST(req: Request) {
  const auth = req.headers.get("authorization") ?? "";
  return mcpPost(req, auth.startsWith("Bearer ") ? auth.slice(7).trim() : "");
}
export const GET = mcpGet;
