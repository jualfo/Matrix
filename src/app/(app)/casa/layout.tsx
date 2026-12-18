import { requireUser } from "@/lib/auth";
import { can } from "@/lib/auth/permissions";
import { Forbidden } from "@/components/forbidden";
import { haStatus } from "@/lib/ha/client";
import { CasaProvider } from "@/components/casa/store";

export default async function CasaLayout({ children }: { children: React.ReactNode }) {
  const { user } = await requireUser();
  if (!can(user.role, "infra.manage")) return <Forbidden what="Casa" />;
  const st = await haStatus();
  return <CasaProvider enabled={st.connected}>{children}</CasaProvider>;
}
