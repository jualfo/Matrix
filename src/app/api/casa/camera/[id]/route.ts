import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { can } from "@/lib/auth/permissions";
import { cameraSnapshot } from "@/lib/ha/client";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const s = await getSession();
  if (!s?.session.twoFactorVerifiedAt || !can(s.user.role, "infra.view")) return new NextResponse("No autorizado", { status: 401 });
  try {
    const res = await cameraSnapshot((await params).id);
    return new NextResponse(res.body, { headers: { "Content-Type": res.headers.get("content-type") ?? "image/jpeg", "Cache-Control": "private, no-store" } });
  } catch {
    return new NextResponse("Sin imagen", { status: 502 });
  }
}
