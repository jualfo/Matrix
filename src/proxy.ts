import { NextResponse, type NextRequest } from "next/server";

/**
 * Filtro rápido: sin cookie de sesión no se entra a la app.
 * La validación real (BD, 2FA, permisos) la hace cada layout y acción del servidor.
 */
const PUBLIC = ["/f", "/v", "/s", "/api/subir", "/marca", "/login", "/registro", "/privacidad", "/api/auth", "/api/cron", "/api/v1", "/api/mcp", "/api/hooks", "/api/instagram", "/r", "/manifest.webmanifest", "/sw.js", "/offline.html"];

export function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (PUBLIC.some((p) => pathname === p || pathname.startsWith(p + "/"))) return NextResponse.next();
  if (!req.cookies.has("matrix_session")) {
    const url = req.nextUrl.clone();
    url.pathname = "/login";
    url.search = "";
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:png|svg|jpg|ico|webp)$).*)"],
};
