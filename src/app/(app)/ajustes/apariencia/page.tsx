import { cookies } from "next/headers";
import { requireUser } from "@/lib/auth";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { ThemePicker } from "@/components/settings/theme-picker";

export const metadata = { title: "Apariencia" };

export default async function AppearancePage() {
  await requireUser();
  const theme = (await cookies()).get("matrix_theme")?.value === "light" ? "light" : "dark";
  return (
    <>
      <PageHeader title="Apariencia" description="Elige el tema que quieres usar en este navegador." />
      <Card>
        <CardContent className="pt-5">
          <ThemePicker current={theme} />
        </CardContent>
      </Card>
    </>
  );
}
