import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import "./globals.css";
import { RegisterServiceWorker } from "@/components/pwa";

export const metadata: Metadata = {
  title: { default: "Matrix", template: "%s · Matrix" },
  description: "Centro de control de Julio: proyectos, infraestructura, finanzas e IA.",
  robots: { index: false, follow: false },
  applicationName: "Matrix",
  appleWebApp: { capable: true, title: "Matrix", statusBarStyle: "black" },
  icons: {
    icon: [{ url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180" }],
  },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: "#0a0a0a",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const theme = (await cookies()).get("matrix_theme")?.value ?? "dark";
  return (
    <html lang="es" className={`${theme === "light" ? "" : "dark"} h-full`} suppressHydrationWarning>
      <body className="min-h-full text-sm">
        {children}
        <RegisterServiceWorker />
      </body>
    </html>
  );
}
