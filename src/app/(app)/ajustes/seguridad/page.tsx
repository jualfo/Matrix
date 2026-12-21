import { redirect } from "next/navigation";

/** Vive ahora dentro del centro de ajustes. */
export default function Page() {
  redirect("/ajustes?seccion=seguridad");
}
