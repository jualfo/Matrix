import type { MetadataRoute } from "next";

/** Matrix como app instalable (PWA): pantalla completa, icono propio y accesos directos. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Matrix",
    short_name: "Matrix",
    description: "Centro de control de Julio: proyectos, infraestructura, finanzas e IA.",
    lang: "es-DO",
    dir: "ltr",
    start_url: "/",
    scope: "/",
    display: "standalone",
    display_override: ["window-controls-overlay", "standalone"],
    orientation: "any",
    background_color: "#0a0a0a",
    theme_color: "#0a0a0a",
    categories: ["productivity", "business"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Proyectos", url: "/proyectos", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Redactar correo", url: "/correo/redactar", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Casa", url: "/casa", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Vault", url: "/vault", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Actividad", url: "/actividad", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
    ],
  };
}
