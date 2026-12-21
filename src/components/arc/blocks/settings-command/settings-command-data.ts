/** Ajustes de Matrix que se editan desde la paleta de ajustes (bloque Pro «Settings command» de Arc). */
import { Bell, Building2, House, MonitorSmartphone, Palette, ShieldCheck, UserRound, type LucideIcon } from "lucide-react";

export type SettingsSectionId = string;
export type SettingOption = { value: string; label: string };
export type SettingValue = string | boolean;
export type SettingValues = Record<string, SettingValue>;

/** wide: la sección usa todo el ancho (para bloques como la matriz de notificaciones). */
export type SettingsSection = { id: SettingsSectionId; label: string; description: string; icon?: LucideIcon; wide?: boolean };

export type SettingDefinition = {
  id: string;
  section: SettingsSectionId;
  label: string;
  description: string;
  /** switch: sí o no. segmented: dos o tres opciones cortas. select: una lista larga. text: una línea.
   *  custom: el control lo pone la página (botones, formularios, listas); no cuenta como cambio sin guardar. */
  kind: "switch" | "segmented" | "select" | "text" | "custom";
  /** custom: el contenido va debajo del texto, a todo el ancho de la fila. */
  stacked?: boolean;
  options?: SettingOption[];
  /** Palabras extra con las que se busca, como «2fa» para la verificación en dos pasos. */
  keywords?: string[];
  placeholder?: string;
  prefix?: string;
  /** Validación de los campos de texto. */
  required?: boolean;
  format?: "email" | "url" | "rnc" | "phone";
  maxLength?: number;
};

export const settingsSections: SettingsSection[] = [
  { id: "profile", label: "Perfil", description: "Tu nombre y tu zona horaria dentro de Matrix.", icon: UserRound },
  { id: "appearance", label: "Apariencia", description: "Cómo se ve Matrix para ti.", icon: Palette },
  { id: "home", label: "Inicio", description: "Qué bloques ves en el resumen del día.", icon: House },
  { id: "security", label: "Seguridad", description: "Verificación en dos pasos, códigos de respaldo y cuentas con las que entras.", icon: ShieldCheck },
  { id: "sessions", label: "Sesiones", description: "Dispositivos con la sesión abierta.", icon: MonitorSmartphone },
  { id: "notifications", label: "Notificaciones", description: "Por dónde te llega cada alerta de Matrix: dentro de la app, por correo o por webhook.", icon: Bell, wide: true },
  { id: "billing", label: "Empresa y facturación", description: "Datos del emisor que salen en cada factura y e-CF.", icon: Building2 },
];

export const TIMEZONES: SettingOption[] = [
  { value: "America/Santo_Domingo", label: "Santo Domingo (GMT-4)" },
  { value: "America/New_York", label: "Nueva York" },
  { value: "America/Bogota", label: "Bogotá (GMT-5)" },
  { value: "America/Mexico_City", label: "Ciudad de México (GMT-6)" },
  { value: "Europe/Madrid", label: "Madrid" },
  { value: "UTC", label: "UTC" },
];

export const settingDefinitions: SettingDefinition[] = [
  { id: "name", section: "profile", label: "Nombre", description: "Aparece en la actividad, las facturas y los correos.", kind: "text", required: true, maxLength: 120, keywords: ["usuario", "perfil", "cuenta"] },
  { id: "timezone", section: "profile", label: "Zona horaria", description: "Fechas, recordatorios y resúmenes siguen esta zona.", kind: "select", options: TIMEZONES, keywords: ["hora", "reloj", "región", "utc", "gmt"] },

  { id: "theme", section: "appearance", label: "Tema", description: "Se guarda en este navegador.", kind: "segmented", options: [{ value: "dark", label: "Oscuro" }, { value: "light", label: "Claro" }], keywords: ["modo oscuro", "modo claro", "noche", "color"] },
  { id: "accent", section: "appearance", label: "Color de acento", description: "Botones, interruptores y elementos activos.", kind: "select", options: [{ value: "verde", label: "Verde" }, { value: "azul", label: "Azul" }, { value: "violeta", label: "Violeta" }, { value: "naranja", label: "Naranja" }], keywords: ["marca", "color", "tono"] },
  { id: "density", section: "appearance", label: "Densidad", description: "Compacta muestra más filas en tablas y listas.", kind: "segmented", options: [{ value: "normal", label: "Normal" }, { value: "compact", label: "Compacta" }], keywords: ["espaciado", "filas", "compacto"] },
  { id: "font", section: "appearance", label: "Tipografía", description: "Letra del sistema o texto más grande en las tablas.", kind: "segmented", options: [{ value: "normal", label: "Normal" }, { value: "system", label: "Sistema" }, { value: "large", label: "Grande" }], keywords: ["letra", "fuente", "tamaño", "accesibilidad", "zoom"] },

  { id: "widget.stats", section: "home", label: "Indicadores", description: "Totales de proyectos, tareas y facturación.", kind: "switch", keywords: ["kpi", "resumen", "panel"] },
  { id: "widget.links", section: "home", label: "Accesos rápidos", description: "Atajos a los módulos que más usas.", kind: "switch", keywords: ["atajos", "panel"] },
  { id: "widget.deadlines", section: "home", label: "Plazos y vencidas", description: "Tareas que vencen pronto o ya vencieron.", kind: "switch", keywords: ["vencimientos", "pendientes", "panel"] },
  { id: "widget.agenda", section: "home", label: "Próximas entregas", description: "Lo que viene en el calendario.", kind: "switch", keywords: ["calendario", "agenda", "panel"] },
  { id: "widget.activity", section: "home", label: "Actividad", description: "Lo último que pasó en Matrix.", kind: "switch", keywords: ["historial", "registro", "panel"] },

  { id: "two-factor", section: "security", label: "Verificación en dos pasos", description: "Obligatoria en Matrix. Se pide al entrar y antes de ver secretos del Vault.", kind: "custom", keywords: ["2fa", "mfa", "otp", "autenticador", "totp", "teléfono"] },
  { id: "backup-codes", section: "security", label: "Códigos de respaldo", description: "Para entrar si pierdes el teléfono. Generar nuevos invalida los anteriores.", kind: "custom", stacked: true, keywords: ["recuperación", "respaldo", "2fa", "códigos"] },
  { id: "password", section: "security", label: "Contraseña", description: "Para entrar con tu correo además de Google o GitHub. Mínimo 12 caracteres.", kind: "custom", stacked: true, keywords: ["clave", "password", "cambiar contraseña", "login"] },
  { id: "linked-google", section: "security", label: "Google", description: "Entrar con tu cuenta de Google.", kind: "custom", keywords: ["cuentas vinculadas", "oauth", "login", "gmail"] },
  { id: "linked-github", section: "security", label: "GitHub", description: "Entrar con tu cuenta de GitHub.", kind: "custom", keywords: ["cuentas vinculadas", "oauth", "login"] },

  { id: "sessions-list", section: "sessions", label: "Sesiones abiertas", description: "Cierra las que no reconozcas.", kind: "custom", stacked: true, keywords: ["dispositivos", "cerrar sesión", "navegador", "ip", "logout"] },

  { id: "alert-routing", section: "notifications", label: "Canales por evento", description: "Los cambios se guardan solos y se pueden deshacer.", kind: "custom", stacked: true, keywords: ["alertas", "avisos", "correo", "webhook", "silenciar", "notificaciones", "monitor", "dgii", "citas"] },

  { id: "billing.razonSocial", section: "billing", label: "Razón social", description: "Nombre legal del emisor ante la DGII.", kind: "text", maxLength: 150, keywords: ["empresa", "nombre legal", "dgii"] },
  { id: "billing.nombreComercial", section: "billing", label: "Nombre comercial", description: "El que ven tus clientes en la factura.", kind: "text", maxLength: 150, keywords: ["marca", "empresa"] },
  { id: "billing.rnc", section: "billing", label: "RNC o cédula", description: "Se valida con el dígito verificador.", kind: "text", format: "rnc", placeholder: "101000000", keywords: ["rnc", "cedula", "impuestos", "dgii", "fiscal"] },
  { id: "billing.correo", section: "billing", label: "Correo de facturación", description: "Sale en la factura y recibe las respuestas.", kind: "text", format: "email", placeholder: "facturas@empresa.com", keywords: ["email", "correo", "contacto"] },
  { id: "billing.telefono", section: "billing", label: "Teléfono", description: "Contacto impreso en la factura.", kind: "text", format: "phone", placeholder: "809-000-0000", keywords: ["teléfono", "contacto", "celular"] },
  { id: "billing.website", section: "billing", label: "Sitio web", description: "Opcional. Se imprime al pie.", kind: "text", format: "url", placeholder: "https://", keywords: ["web", "página", "url"] },
  { id: "billing.dueDays", section: "billing", label: "Vencimiento por defecto", description: "Días de crédito de cada factura nueva.", kind: "select", options: [{ value: "0", label: "Al contado" }, { value: "7", label: "7 días" }, { value: "15", label: "15 días" }, { value: "30", label: "30 días" }, { value: "45", label: "45 días" }, { value: "60", label: "60 días" }], keywords: ["plazo", "crédito", "términos", "pago"] },
  { id: "billing.ecfEnvironment", section: "billing", label: "Ambiente e-CF", description: "Producción envía comprobantes reales a la DGII.", kind: "segmented", options: [{ value: "TesteCF", label: "Pruebas" }, { value: "CerteCF", label: "Certificación" }, { value: "eCF", label: "Producción" }], keywords: ["dgii", "ecf", "comprobante", "producción", "pruebas"] },
  { id: "billing.sello", section: "billing", label: "Sello en la factura", description: "Estampa el sello de tinta junto a la firma.", kind: "switch", keywords: ["sello", "firma", "pdf"] },
  { id: "billing.firmaNombre", section: "billing", label: "Nombre de la firma", description: "Quien firma las facturas impresas.", kind: "text", maxLength: 40, keywords: ["firma", "pdf"] },
];

/** Antes de escribir: los ajustes que más se buscan. */
export const suggestedSettingIds = ["theme", "two-factor", "sessions-list", "timezone", "billing.ecfEnvironment"];

/** Valores vacíos: la página los sustituye por los guardados. */
export const savedSettings: SettingValues = {};
