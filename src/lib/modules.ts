import {
  Activity,
  Bot,
  CalendarDays,
  CandlestickChart,
  Code2,
  FolderKanban,
  GitBranch,
  Home,
  KeyRound,
  Landmark,
  Mail,
  Music2,
  Receipt,
  Scale,
  Server,
  Settings,
  Users,
  CalendarClock,
  HouseWifi,
  type LucideIcon,
} from "lucide-react";

/**
 * Mapa de módulos de Matrix. Dirige el menú de dos niveles:
 * el riel muestra los módulos y el panel contextual las secciones del módulo activo.
 * `ready: false` → la ruta muestra "Próximamente" hasta que se construya en su fase.
 */
export type ModuleSection = { label: string; href: string };
export type MatrixModule = {
  id: string;
  label: string;
  icon: LucideIcon;
  href: string;
  ready: boolean;
  phase: number;
  group: "main" | "work" | "money" | "system";
  description: string;
  sections: ModuleSection[];
  /** El módulo trae su propia navegación (p. ej. Correo): sin panel contextual y a todo el ancho. */
  ownNav?: boolean;
};

export const MODULES: MatrixModule[] = [
  {
    id: "inicio",
    label: "Inicio",
    icon: Home,
    href: "/",
    ready: true,
    phase: 1,
    group: "main",
    description: "Resumen del día",
    sections: [
      { label: "Resumen", href: "/" },
      { label: "Actividad reciente", href: "/actividad" },
    ],
  },
  {
    id: "ia",
    label: "IA 360",
    icon: Bot,
    href: "/ia",
    ready: true,
    phase: 3,
    group: "main",
    description: "Asistente con acceso a todo Matrix",
    sections: [
      { label: "Chat", href: "/ia" },
      { label: "Historial", href: "/ia/historial" },
      { label: "Prompts", href: "/ia/prompts" },
      { label: "Uso", href: "/ia/uso" },
      { label: "Conexiones", href: "/ia/conexiones" },
    ],
    ownNav: true,
  },
  {
    id: "proyectos",
    label: "Proyectos",
    icon: FolderKanban,
    href: "/proyectos",
    ready: true,
    phase: 1,
    group: "work",
    description: "Hub de cada proyecto",
    sections: [
      { label: "Todos los proyectos", href: "/proyectos" },
      { label: "Cronograma", href: "/proyectos/cronograma" },
      { label: "Activos", href: "/proyectos?estado=active" },
      { label: "En pausa", href: "/proyectos?estado=paused" },
      { label: "Terminados", href: "/proyectos?estado=done" },
      { label: "Archivados", href: "/proyectos?estado=archived" },
    ],
  },
  {
    id: "correo",
    label: "Correo",
    icon: Mail,
    href: "/correo",
    ready: true,
    phase: 2,
    group: "work",
    description: "Centro de correos unificado",
    ownNav: true,
    sections: [
      { label: "Bandeja unificada", href: "/correo" },
      { label: "No leídos", href: "/correo?carpeta=unread" },
      { label: "Destacados", href: "/correo?carpeta=starred" },
      { label: "Enviados", href: "/correo?carpeta=sent" },
      { label: "Archivados", href: "/correo?carpeta=archive" },
      { label: "Papelera", href: "/correo?carpeta=trash" },
      { label: "Redactar", href: "/correo/redactar" },
      { label: "Cuentas", href: "/correo/cuentas" },
    ],
  },
  {
    id: "calendario",
    label: "Calendario",
    icon: CalendarDays,
    href: "/calendario",
    ready: true,
    phase: 2,
    group: "work",
    description: "Semana, mes y agenda",
    sections: [
      { label: "Semana", href: "/calendario" },
      { label: "Mes", href: "/calendario?vista=mes" },
      { label: "Agenda", href: "/calendario?vista=agenda" },
      { label: "Planificar mi semana", href: "/calendario/planificar" },
    ],
  },
  {
    id: "reservas",
    label: "Reservas",
    icon: CalendarClock,
    href: "/reservas",
    ready: true,
    phase: 3,
    group: "work",
    description: "Disponibilidad y citas",
    sections: [
      { label: "Próximas citas", href: "/reservas" },
      { label: "Tipos de cita", href: "/reservas/tipos" },
    ],
  },
  {
    id: "equipo",
    label: "Equipo",
    icon: Users,
    href: "/equipo",
    ready: true,
    phase: 2,
    group: "work",
    description: "Directorio y roles",
    sections: [{ label: "Equipo e invitaciones", href: "/equipo" }],
  },
  {
    id: "infra",
    label: "Infraestructura",
    icon: Server,
    href: "/infra",
    ready: true,
    phase: 2,
    group: "system",
    description: "Servidores, DNS, dominios y terminales",
    sections: [
      { label: "Resumen", href: "/infra" },
      { label: "Servidores", href: "/infra/servidores" },
      { label: "Terminal", href: "/infra/terminal" },
      { label: "Variables de entorno", href: "/infra/variables" },
      { label: "Dominios y DNS", href: "/infra/dominios" },
      { label: "Monitoreo", href: "/infra/monitores" },
      { label: "Alertas", href: "/infra/alertas" },
    ],
  },
  {
    id: "desarrollo",
    label: "Desarrollo",
    icon: Code2,
    href: "/desarrollo",
    ready: true,
    phase: 3,
    group: "system",
    description: "APIs, webhooks e integraciones",
    sections: [
      { label: "API de Matrix y llaves", href: "/desarrollo" },
      { label: "Webhooks", href: "/desarrollo/webhooks" },
      { label: "Webhook tester", href: "/desarrollo/tester" },
      { label: "Librería de APIs", href: "/desarrollo/librerias" },
      { label: "Integraciones", href: "/desarrollo/integraciones" },
    ],
  },
  {
    id: "github",
    label: "GitHub",
    icon: GitBranch,
    href: "/github",
    ready: true,
    phase: 2,
    group: "system",
    description: "Repos, PRs, deploys y changelog",
    sections: [
      { label: "Repositorios", href: "/github" },
      { label: "Actividad", href: "/github/actividad" },
      { label: "Pull requests", href: "/github/pulls" },
      { label: "Issues", href: "/github/issues" },
      { label: "Actions y deploys", href: "/github/actions" },
    ],
  },
  {
    id: "legal",
    label: "Legal",
    icon: Scale,
    href: "/legal",
    ready: true,
    phase: 4,
    group: "money",
    description: "Contratos con aceptación electrónica",
    sections: [
      { label: "Documentos", href: "/legal" },
      { label: "Nuevo documento", href: "/legal/nuevo" },
      { label: "Esperando aceptación", href: "/legal?estado=sent" },
      { label: "Aceptados", href: "/legal?estado=signed" },
      { label: "Nueva plantilla", href: "/legal/plantillas/nueva" },
    ],
  },
  {
    id: "facturacion",
    label: "Facturación",
    icon: Receipt,
    href: "/facturacion",
    ready: true,
    phase: 2,
    group: "money",
    description: "Invoice Studio y cobros",
    sections: [
      { label: "Facturas", href: "/facturacion" },
      { label: "Estudio de facturas", href: "/facturacion/estudio" },
      { label: "Nueva factura", href: "/facturacion/nueva" },
      { label: "Cotizaciones", href: "/facturacion?tipo=quote" },
      { label: "Por cobrar", href: "/facturacion?estado=pendiente" },
      { label: "Clientes", href: "/facturacion/clientes" },
      { label: "e-CF y DGII", href: "/facturacion/ecf" },
    ],
  },
  {
    id: "finanzas",
    label: "Finanzas",
    icon: Landmark,
    href: "/finanzas",
    ready: true,
    phase: 3,
    group: "money",
    description: "Ingresos y gastos del negocio y de la casa, cuentas, reporte e impuestos",
    sections: [
      { label: "Resumen", href: "/finanzas" },
      { label: "Ingresos y gastos", href: "/finanzas/movimientos" },
      { label: "Por pagar", href: "/finanzas/por-pagar" },
      { label: "Escanear factura o recibo", href: "/finanzas/escanear" },
      { label: "Cuentas y tarjetas", href: "/finanzas/cuentas" },
      { label: "Reporte", href: "/finanzas/reporte" },
      { label: "Impuestos (DGII)", href: "/finanzas/impuestos" },
      { label: "Metas", href: "/finanzas/metas" },
    ],
  },
  {
    id: "mercado",
    label: "Mercado",
    icon: CandlestickChart,
    href: "/mercado",
    ready: true,
    phase: 4,
    group: "money",
    description: "Market terminal: acciones, futuros, cripto y divisas, con tu cartera",
    sections: [
      { label: "Terminal", href: "/mercado" },
      { label: "Mi cartera", href: "/mercado/cartera" },
      { label: "Alertas de precio", href: "/mercado/alertas" },
      { label: "Ajustes", href: "/mercado/ajustes" },
    ],
  },
  {
    id: "casa",
    label: "Casa",
    icon: HouseWifi,
    href: "/casa",
    ready: true,
    phase: 3,
    group: "main",
    description: "Home Assistant completo: dispositivos, automatizaciones, historial, listas, herramientas y sistema",
    sections: [
      { label: "Panel", href: "/casa" },
      { label: "Entidades", href: "/casa/entidades" },
      { label: "Automatizaciones", href: "/casa/automatizaciones" },
      { label: "Historial y registro", href: "/casa/historial" },
      { label: "Listas", href: "/casa/listas" },
      { label: "Alexa", href: "/casa/alexa" },
      { label: "Herramientas", href: "/casa/herramientas" },
      { label: "Sistema", href: "/casa/sistema" },
      { label: "Conexión", href: "/casa/conexion" },
    ],
  },
  {
    id: "musica",
    label: "Música",
    icon: Music2,
    href: "/musica/youtube",
    ready: true,
    phase: 4,
    group: "main",
    description: "YouTube Music (gratis) y Spotify",
    sections: [
      { label: "YouTube Music", href: "/musica/youtube" },
      { label: "Spotify", href: "/musica" },
      { label: "Playlists de Spotify", href: "/musica/playlists" },
      { label: "Buscar en Spotify", href: "/musica/buscar" },
      { label: "Conexión con Spotify", href: "/musica/conexion" },
    ],
  },
  {
    id: "vault",
    label: "Vault",
    icon: KeyRound,
    href: "/vault",
    ready: true,
    phase: 1,
    group: "system",
    description: "Accesos y secretos cifrados",
    sections: [
      { label: "Todos", href: "/vault" },
      { label: "Contraseñas", href: "/vault?tipo=password" },
      { label: "Servidores", href: "/vault?tipo=server" },
      { label: "API keys", href: "/vault?tipo=api_key" },
      { label: "Llaves SSH", href: "/vault?tipo=ssh_key" },
      { label: "Notas seguras", href: "/vault?tipo=note" },
    ],
  },
  {
    id: "actividad",
    label: "Actividad",
    icon: Activity,
    href: "/actividad",
    ready: true,
    phase: 1,
    group: "system",
    description: "Registro de todo lo que pasa",
    sections: [
      { label: "Todo", href: "/actividad" },
      { label: "Acceso", href: "/actividad?tipo=auth" },
      { label: "Proyectos", href: "/actividad?tipo=project" },
      { label: "Tareas", href: "/actividad?tipo=task" },
      { label: "Vault", href: "/actividad?tipo=vault" },
      { label: "Seguridad", href: "/actividad?tipo=security" },
    ],
  },
  {
    id: "ajustes",
    label: "Ajustes",
    icon: Settings,
    href: "/ajustes",
    ready: true,
    phase: 1,
    group: "system",
    description: "Perfil, apariencia, Inicio, seguridad, sesiones y facturación",
    // El centro de ajustes trae su propia navegación por secciones.
    ownNav: true,
    sections: [
      { label: "General", href: "/ajustes" },
      { label: "Seguridad", href: "/ajustes?seccion=seguridad" },
      { label: "Sesiones", href: "/ajustes?seccion=sesiones" },
      { label: "Notificaciones", href: "/ajustes?seccion=notificaciones" },
    ],
  },
];

export function moduleById(id: string) {
  return MODULES.find((m) => m.id === id);
}

/** Módulo activo a partir de la ruta actual. */
export function moduleForPath(pathname: string): MatrixModule {
  if (pathname.startsWith("/m/")) {
    const id = pathname.split("/")[2];
    return moduleById(id) ?? MODULES[0];
  }
  const first = "/" + (pathname.split("/")[1] ?? "");
  return MODULES.find((m) => m.href !== "/" && "/" + (m.href.split("/")[1] ?? "") === first) ?? MODULES[0];
}
