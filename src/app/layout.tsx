import type { Metadata } from "next";
import { cookies } from "next/headers";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Matrix", template: "%s · Matrix" },
  description: "Centro de control de Julio: proyectos, infraestructura, finanzas e IA.",
  robots: { index: false, follow: false },
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const theme = (await cookies()).get("matrix_theme")?.value ?? "dark";
  return (
    <html lang="es" className={`${theme === "light" ? "" : "dark"} h-full`} suppressHydrationWarning>
      <body className="min-h-full text-sm">{children}</body>
    </html>
  );
}
