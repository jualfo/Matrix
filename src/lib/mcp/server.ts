import "server-only";
import { z } from "zod";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { callerFromKey } from "@/lib/dev/api-auth";
import { TOOLS, ToolError, type ToolCtx } from "./tools";

const VERSIONS = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"];
type Rpc = { jsonrpc: "2.0"; id?: string | number | null; method: string; params?: Record<string, unknown> };

/**
 * Herramientas que respetan una llave limitada a un proyecto (filtran por ctx.projectId).
 * Con una llave así, el resto (correo, facturas, clientes, finanzas, DNS, casa…) ni se lista ni se ejecuta.
 */
export const PROJECT_SCOPED_TOOLS = new Set(["activity_recent", "projects_list", "project_get", "project_update", "tasks_list", "task_create", "task_update", "subtasks_create", "plan_week", "records_list"]);
const visible = (name: string, ctx?: Pick<ToolCtx, "projectId">) => !ctx?.projectId || PROJECT_SCOPED_TOOLS.has(name);

export const toolList = (ctx?: Pick<ToolCtx, "projectId">) =>
  TOOLS.filter((t) => visible(t.name, ctx)).map((t) => ({
    name: t.name,
    title: t.title,
    description: t.description + ("write" in t && t.write ? " (Modifica datos en Matrix.)" : ""),
    inputSchema: z.toJSONSchema(t.input, { target: "draft-7", io: "input" }),
    annotations: { title: t.title, readOnlyHint: !("write" in t && t.write), destructiveHint: t.name === "action_run", openWorldHint: true },
  }));

const result = (id: Rpc["id"], r: unknown) => ({ jsonrpc: "2.0" as const, id: id ?? null, result: r });
const error = (id: Rpc["id"], code: number, message: string) => ({ jsonrpc: "2.0" as const, id: id ?? null, error: { code, message } });

async function handle(msg: Rpc, ctx: ToolCtx) {
  switch (msg.method) {
    case "initialize": {
      const asked = String(msg.params?.protocolVersion ?? "");
      return result(msg.id, {
        protocolVersion: VERSIONS.includes(asked) ? asked : VERSIONS[1],
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: "matrix", title: "Matrix", version: "2.0.0" },
        instructions:
          "Matrix es el sistema de control de Julio: proyectos y tareas, correo, calendario, facturación e-CF, finanzas, DNS y servidores, casa (Home Assistant), mercado y música. Empieza con matrix_summary. Las herramientas con nombre cubren lo más usado; para todo lo demás: actions_catalog lista cada acción de la web, action_run la ejecuta y records_list lee cualquier tabla (para ids). Fechas en hora de Santo Domingo (UTC-4). Antes de borrar, anular, emitir a la DGII, enviar correos, cambiar DNS, tocar la casa o el equipo, confirma con el usuario. Alexa se oye en casa: nada personal por ahí.",
      });
    }
    case "ping":
      return result(msg.id, {});
    case "tools/list":
      return result(msg.id, { tools: toolList(ctx) });
    case "tools/call": {
      const name = String(msg.params?.name ?? "");
      const t = TOOLS.find((x) => x.name === name);
      if (!t) return error(msg.id, -32602, `Herramienta desconocida: ${name}`);
      if (!visible(t.name, ctx))
        return result(msg.id, { isError: true, content: [{ type: "text", text: "Esta llave está limitada a un proyecto: esta herramienta no está disponible con ella." }] });
      if ("write" in t && t.write && ctx.scope !== "write")
        return result(msg.id, { isError: true, content: [{ type: "text", text: "Esta llave de Matrix es de solo lectura. Crea una de lectura y escritura en Desarrollo › API." }] });
      const parsed = t.input.safeParse(msg.params?.arguments ?? {});
      if (!parsed.success) return result(msg.id, { isError: true, content: [{ type: "text", text: `Argumentos no válidos: ${parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ")}` }] });
      try {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any -- cada herramienta valida su propio esquema arriba
        const out = await (t.run as (a: any, c: ToolCtx) => Promise<unknown>)(parsed.data, ctx);
        const text = JSON.stringify(out ?? { ok: true }, null, 1);
        return result(msg.id, { content: [{ type: "text", text: text.length > 90_000 ? `${text.slice(0, 90_000)}\n…(recortado)` : text }] });
      } catch (e) {
        // Los errores de base de datos traen la consulta y sus valores: esos no salen, solo un aviso genérico.
        const internal = !(e instanceof ToolError) && (typeof e !== "object" || e === null || "sqlMessage" in e || "errno" in e || /failed query|sql|ER_[A-Z_]+/i.test(e instanceof Error ? `${e.message} ${String((e as { cause?: unknown }).cause ?? "")}` : ""));
        const m = internal ? `Error interno al ejecutar ${name}. Quedó registrado en el servidor.` : e instanceof Error ? e.message : String(e);
        if (!(e instanceof ToolError)) console.error(`[mcp] ${name}`, e);
        return result(msg.id, { isError: true, content: [{ type: "text", text: m }] });
      }
    }
    default:
      if (msg.method.startsWith("notifications/")) return null;
      return error(msg.id, -32601, `Método no soportado: ${msg.method}`);
  }
}

/** Endpoint MCP (Streamable HTTP, sin sesión): JSON-RPC por POST, respuesta en JSON. */
export async function mcpPost(req: Request, rawKey: string) {
  const caller = await callerFromKey(rawKey);
  if (!caller) return Response.json(error(null, -32001, "Llave de Matrix no válida o revocada."), { status: 401 });
  const [u] = await db().select({ name: schema.users.name }).from(schema.users).where(eq(schema.users.id, caller.userId)).limit(1);
  const ctx: ToolCtx = { ...caller, userName: u?.name ?? "Usuario" };
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return Response.json(error(null, -32700, "JSON no válido"), { status: 400 });
  }
  const batch = Array.isArray(body);
  const msgs = (batch ? body : [body]) as Rpc[];
  const out = (await Promise.all(msgs.map((m) => handle(m, ctx)))).filter((r) => r !== null);
  if (!out.length) return new Response(null, { status: 202 });
  return Response.json(batch ? out : out[0], { headers: { "Cache-Control": "no-store" } });
}

export const mcpGet = () => new Response("Usa POST (MCP Streamable HTTP).", { status: 405, headers: { Allow: "POST" } });
