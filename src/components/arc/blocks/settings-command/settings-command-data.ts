/** Ajustes de Matrix que se editan desde la paleta de ajustes (bloque Pro «Settings command» de Arc). */
import { Building2, House, Palette, UserRound, type LucideIcon } from "lucide-react";

export type SettingsSectionId = string;
export type SettingOption = { value: string; label: string };
export type SettingValue = string | boolean;
export type SettingValues = Record<string, SettingValue>;

export type SettingsSection = { id: SettingsSectionId; label: string; description: string; icon?: LucideIcon };

export type SettingDefinition = {
  id: string;
  section: SettingsSectionId;
  label: string;
  description: string;
  /** switch: sí o no. segmented: dos o tres opciones cortas. select: una lista larga. text: una línea. */
  kind: "switch" | "segmented" | "select" | "text";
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
export const suggestedSettingIds = ["theme", "accent", "timezone", "billing.ecfEnvironment", "widget.activity"];

/** Valores vacíos: la página los sustituye por los guardados. */
export const savedSettings: SettingValues = {};
