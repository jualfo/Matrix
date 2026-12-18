import { mcpGet, mcpPost } from "@/lib/mcp/server";

export const dynamic = "force-dynamic";

/** MCP con la llave en la URL (conectores personalizados de claude.ai, que no permiten cabeceras). */
export async function POST(req: Request, { params }: { params: Promise<{ key: string }> }) {
  return mcpPost(req, (await params).key);
}
export const GET = mcpGet;
