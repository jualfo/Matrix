import { NextResponse, type NextRequest } from "next/server";
import { getSession } from "@/lib/auth";
import { mailAccount, providerFor, splitMailId } from "@/lib/mail";

export async function GET(req: NextRequest) {
  const s = await getSession();
  if (!s?.session.twoFactorVerifiedAt) return new NextResponse("No autorizado", { status: 401 });
  const id = req.nextUrl.searchParams.get("id") ?? "";
  const att = req.nextUrl.searchParams.get("att") ?? "";
  const { accountId, providerId } = splitMailId(id);
  const acc = await mailAccount(s.user.id, accountId);
  const p = providerFor(acc);
  try {
    const file = await p.attachment(providerId, att);
    return new NextResponse(new Uint8Array(file.content), {
      headers: {
        "Content-Type": file.mimeType,
        "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(file.filename)}`,
        "Cache-Control": "private, no-store",
      },
    });
  } finally {
    await p.close?.();
  }
}
