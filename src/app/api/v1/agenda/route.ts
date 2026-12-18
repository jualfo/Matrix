import { NextResponse } from "next/server";
import { apiCaller } from "@/lib/dev/api-auth";
import { calendarItems } from "@/lib/calendar";
import { addDays, localDayStartUtc, todayLocal } from "@/lib/dates";

export async function GET(req: Request) {
  const c = await apiCaller(req);
  if (c instanceof NextResponse) return c;
  const days = Math.min(31, Math.max(1, Number(new URL(req.url).searchParams.get("dias") ?? 7)));
  const today = todayLocal();
  const { items } = await calendarItems(c.userId, localDayStartUtc(today), localDayStartUtc(addDays(today, days)));
  return NextResponse.json(items.map((i) => ({ title: i.title, start: i.start, end: i.end, allDay: i.allDay, source: i.source, location: i.location ?? null })));
}
