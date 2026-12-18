import { requireUser } from "@/lib/auth";
import { can } from "@/lib/auth/permissions";
import { Forbidden } from "@/components/forbidden";

export default async function BillingLayout({ children }: { children: React.ReactNode }) {
  const { user } = await requireUser();
  return can(user.role, "billing.view") ? children : <Forbidden what="Facturación" />;
}
