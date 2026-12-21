import { redirect } from "next/navigation";

/** La apariencia vive ahora en el centro de ajustes. */
export default function AppearancePage() {
  redirect("/ajustes?seccion=apariencia");
}
