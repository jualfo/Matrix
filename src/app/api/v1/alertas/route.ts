import { NextResponse } from "next/server";
import { desc, isNull } from "drizzle-orm";
import { db, schema } from "@/db";
import { apiCaller } from "@/lib/dev/api-auth";

export async function GET(req: Request) {
  const c = await apiCaller(req);
  if (c instanceof NextResponse) return c;
  const rows = await db().select().from(schema.alerts).where(isNull(schema.alerts.readAt)).orderBy(desc(schema.alerts.id)).limit(50);
  return NextResponse.json(rows.map((a) => ({ id: a.id, severity: a.severity, title: a.title, body: a.body, at: a.createdAt })));
}
