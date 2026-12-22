/** Secciones del hub de un proyecto: todo lo del proyecto en un solo sitio. */
export const PROJECT_SECTIONS = [
  { id: "", label: "Resumen", ready: true },
  { id: "tareas", label: "Tareas", ready: true },
  { id: "facturacion", label: "Facturación", ready: true },
  { id: "legal", label: "Legal", ready: true },
  { id: "github", label: "GitHub", ready: true },
  { id: "archivos", label: "Archivos", ready: true },
  { id: "correos", label: "Correos", ready: true },
  { id: "calendario", label: "Calendario", ready: true },
  { id: "infra", label: "Dominios y servidores", ready: true },
  { id: "apis", label: "APIs", ready: true },
  { id: "variables", label: "Variables de entorno", ready: true },
  { id: "ia", label: "IA", ready: true },
  { id: "equipo", label: "Equipo", ready: true },
  { id: "actividad", label: "Actividad", ready: true },
  { id: "ajustes", label: "Ajustes", ready: true },
] as const;

export type ProjectSectionId = (typeof PROJECT_SECTIONS)[number]["id"];
