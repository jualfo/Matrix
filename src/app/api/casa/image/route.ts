import { NextResponse } from "next/server";
import { haImage } from "@/lib/ha/client";
import { casaAllowed } from "../_auth";

/** Portadas e imágenes de Home Assistant: ?path=/api/media_player_proxy/... */
export async function GET(req: Request) {
  if (!(await casaAllowed())) return new NextResponse("No autorizado", { status: 401 });
  try {
    const res = await haImage(new URL(req.url).searchParams.get("path") ?? "");
    return new NextResponse(res.body, { headers: { "Content-Type": res.headers.get("content-type") ?? "image/jpeg", "Cache-Control": "private, max-age=60" } });
  } catch {
    return new NextResponse("Sin imagen", { status: 404 });
  }
}
