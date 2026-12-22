import { eq } from "drizzle-orm";
import { Bot, CalendarClock, GitBranch, Globe, House, Mail, Music, Receipt, Server } from "lucide-react";
import { db, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { env } from "@/lib/env";
import { providerStatus, PROVIDERS } from "@/lib/ai/runner";
import { AI_PROVIDERS } from "@/db/schema";
import { godaddyStatus } from "@/lib/dns/godaddy";
import { haStatus } from "@/lib/ha/client";
import type { IntegrationItem } from "@/components/arc/blocks/integrations/integrations";
import { IntegrationsPanel } from "@/components/dev/integrations-panel";
import { requirePermission } from "@/lib/auth";
import { Forbidden } from "@/components/forbidden";

export const metadata = { title: "Integraciones" };

const CATEGORIES = [
  { id: "correo", label: "Correo y agenda" },
  { id: "infra", label: "Desarrollo e infraestructura" },
  { id: "ia", label: "IA" },
  { id: "casa", label: "Casa y ocio" },
  { id: "sistema", label: "Sistema" },
];

const list = (xs: string[], none: string) => (xs.length ? xs.join(", ") : none);

export default async function IntegrationsPage() {
  if (!(await requirePermission("settings.workspace"))) return <Forbidden what="Desarrollo" />;
  const { user } = await requireUser();
  const e = env();
  const d = db();
  const [ints, mail, godaddy, ha] = await Promise.all([
    d.select().from(schema.integrations).where(eq(schema.integrations.userId, user.id)),
    d.select({ kind: schema.mailAccounts.kind, email: schema.mailAccounts.email }).from(schema.mailAccounts),
    godaddyStatus(),
    haStatus(),
  ]);
  const accounts = (p: "google" | "github" | "spotify") => ints.filter((i) => i.provider === p).map((i) => i.account);
  const imap = mail.filter((m) => m.kind === "imap").map((m) => m.email);
  const items: IntegrationItem[] = [
    {
      id: "google",
      name: "Google",
      category: "correo",
      icon: <Mail />,
      description: "Gmail y Google Calendar en Correo y Calendario. Puedes conectar varias cuentas.",
      connected: accounts("google").length > 0,
      detail: `Cuentas: ${list(accounts("google"), "ninguna")}`,
      connectHref: "/api/connect/google",
      manageHref: "/correo/cuentas",
      access: [
        { kind: "read", text: "Leer tu bandeja y tus calendarios" },
        { kind: "write", text: "Enviar correo y crear eventos en tu nombre" },
        { kind: "sync", text: "Traer correo nuevo y cambios de agenda cada minuto" },
      ],
    },
    {
      id: "imap",
      name: "Correos de dominio",
      category: "correo",
      icon: <Globe />,
      description: "Buzones IMAP/SMTP de tus dominios, junto a Gmail en la misma bandeja.",
      connected: imap.length > 0,
      detail: `Buzones: ${list(imap, "ninguno")}`,
      connectHref: "/correo/cuentas",
      manageHref: "/correo/cuentas",
      access: [
        { kind: "read", text: "Leer los buzones que añadas" },
        { kind: "write", text: "Enviar desde esas direcciones" },
        { kind: "sync", text: "Revisar correo nuevo cada minuto" },
      ],
    },
    {
      id: "github",
      name: "GitHub",
      category: "infra",
      icon: <GitBranch />,
      description: "Repositorios, issues, workflows y notas de versión en el módulo GitHub.",
      connected: accounts("github").length > 0,
      detail: `Cuenta: ${list(accounts("github"), "ninguna")}`,
      connectHref: e.GITHUB_CLIENT_ID ? "/api/connect/github" : "/github",
      manageHref: "/github",
      access: [
        { kind: "read", text: "Ver repositorios, commits y ejecuciones de CI" },
        { kind: "write", text: "Crear issues y lanzar o repetir workflows" },
        { kind: "sync", text: "Enlazar repositorios con proyectos de Matrix" },
      ],
    },
    {
      id: "godaddy",
      name: "GoDaddy DNS",
      category: "infra",
      icon: <Server />,
      description: "Registros DNS de tus dominios, editables desde Infraestructura › Dominios.",
      connected: godaddy.connected,
      detail: godaddy.connected ? `Conectado con ${godaddy.keyHint}` : undefined,
      connectHref: "/infra/dominios",
      manageHref: "/infra/dominios",
      canDisconnect: true,
      access: [
        { kind: "read", text: "Listar dominios y sus registros DNS" },
        { kind: "write", text: "Crear, cambiar y borrar registros" },
        { kind: "sync", text: "Importar a Matrix los dominios que falten" },
      ],
    },
    ...AI_PROVIDERS.map((id): IntegrationItem => {
      const st = providerStatus(id);
      return {
        id: `ai-${id}`,
        name: PROVIDERS[id].label,
        category: "ia",
        icon: <Bot />,
        description: `Modelos de ${PROVIDERS[id].label} para IA 360 con tu plan ${PROVIDERS[id].plan}, sin coste por uso.`,
        connected: st.connected,
        detail: st.connected ? `Sesión iniciada con tu plan ${PROVIDERS[id].plan}` : undefined,
        connectHref: "/ia/conexiones",
        manageHref: "/ia/conexiones",
        access: [
          { kind: "read", text: "Leer el contexto que le pases desde Matrix" },
          { kind: "write", text: "Responder, resumir y redactar en IA 360" },
          { kind: "sync", text: st.installed ? "Usar el CLI instalado en el servidor" : "Falta instalar su CLI en el servidor" },
        ],
      };
    }),
    {
      id: "home-assistant",
      name: "Home Assistant",
      category: "casa",
      icon: <House />,
      description: "Luces, cámaras, alarmas y Alexa desde el módulo Casa.",
      connected: ha.connected,
      detail: ha.connected ? `Servidor: ${ha.url}` : undefined,
      connectHref: "/casa/conexion",
      manageHref: "/casa/conexion",
      canDisconnect: true,
      access: [
        { kind: "read", text: "Ver el estado y el historial de tus dispositivos" },
        { kind: "write", text: "Llamar servicios: encender, apagar, anunciar en Alexa" },
        { kind: "sync", text: "Seguir los cambios de estado en vivo" },
      ],
    },
    {
      id: "spotify",
      name: "Spotify",
      category: "casa",
      icon: <Music />,
      description: "Reproductor, búsqueda y listas en el módulo Música.",
      connected: accounts("spotify").length > 0,
      detail: `Cuenta: ${list(accounts("spotify"), "ninguna")}`,
      connectHref: "/api/auth/spotify",
      manageHref: "/musica/conexion",
      canDisconnect: true,
      access: [
        { kind: "read", text: "Ver lo que suena, tus listas y tu biblioteca" },
        { kind: "write", text: "Reproducir, pausar y añadir a la cola" },
        { kind: "sync", text: "Refrescar el token sin pedirte acceso de nuevo" },
      ],
    },
    {
      id: "dgii",
      name: "DGII e-CF",
      category: "sistema",
      icon: <Receipt />,
      description: "Facturación electrónica: certificado, ambiente y envío de comprobantes.",
      connected: !!e.MATRIX_MASTER_KEY,
      detail: "Certificado y ambiente en Facturación",
      connectHref: "/facturacion/ecf",
      manageHref: "/facturacion/ecf",
      access: [
        { kind: "read", text: "Consultar el estado de cada e-CF" },
        { kind: "write", text: "Firmar y enviar comprobantes a la DGII" },
        { kind: "sync", text: "Reintentar los envíos pendientes" },
      ],
    },
    {
      id: "cron",
      name: "Cron interno",
      category: "sistema",
      icon: <CalendarClock />,
      description: "Monitores, webhooks, correo y recordatorios cada minuto.",
      connected: !!e.CRON_SECRET,
      detail: "Se ejecuta cada minuto en el servidor",
      connectHref: "/desarrollo/integraciones",
      access: [
        { kind: "read", text: "Revisar monitores, dominios y certificados" },
        { kind: "write", text: "Lanzar alertas, recordatorios y reintentos" },
        { kind: "sync", text: "Entregar webhooks y sincronizar correo" },
      ],
    },
  ];
  return <IntegrationsPanel items={items} categories={CATEGORIES} />;
}
