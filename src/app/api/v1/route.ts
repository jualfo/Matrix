import { NextResponse } from "next/server";
import { apiCaller } from "@/lib/dev/api-auth";

export async function GET(req: Request) {
  const c = await apiCaller(req);
  if (c instanceof NextResponse) return c;
  return NextResponse.json({
    name: "Matrix API",
    version: 1,
    scope: c.scope,
    endpoints: ["GET /api/v1/resumen", "GET /api/v1/proyectos", "GET /api/v1/proyectos/{slug}", "GET|POST /api/v1/tareas", "GET /api/v1/facturas", "GET /api/v1/alertas", "GET /api/v1/agenda?dias=7"],
  });
}
