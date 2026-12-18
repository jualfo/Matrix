import { requireUser } from "@/lib/auth";
import { can } from "@/lib/auth/permissions";
import { Forbidden } from "@/components/forbidden";

export default async function InfraLayout({ children }: { children: React.ReactNode }) {
  const { user } = await requireUser();
  return can(user.role, "infra.view") ? children : <Forbidden what="Infraestructura" />;
}
