import Link from "next/link";
import { haStatus } from "@/lib/ha/client";

/** Muestra el contenido solo si Home Assistant está conectado. */
export async function NeedHa({ children }: { children: React.ReactNode }) {
  const st = await haStatus();
  if (st.connected) return children;
  return (
    <p className="rounded-lg border border-border p-6 text-center text-sm text-muted-foreground">
      Conecta tu Home Assistant en{" "}
      <Link href="/casa/conexion" className="text-foreground underline">
        Casa › Conexión
      </Link>
      .
    </p>
  );
}
