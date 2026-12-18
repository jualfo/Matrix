import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Matrix es una app privada: todo se renderiza por petición.
  // Cache Components queda desactivado hasta que haya páginas que lo aprovechen.
  cacheComponents: false,
  partialPrefetching: false,
  poweredByHeader: false,
  serverExternalPackages: ["mysql2", "imapflow", "mailparser", "nodemailer", "ssh2", "dgii-ecf", "pdfkit", "fontkit", "sharp", "node-forge", "xml-crypto"],
  experimental: {
    // Adjuntos de correo, certificados .p12 y logos de factura.
    serverActions: { bodySizeLimit: "25mb" },
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
    ];
  },
};

export default nextConfig;
