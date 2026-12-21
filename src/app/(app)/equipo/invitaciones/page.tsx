import { redirect } from "next/navigation";

/** Las invitaciones viven ahora en el mismo bloque del equipo. */
export default function InvitesPage() {
  redirect("/equipo");
}
