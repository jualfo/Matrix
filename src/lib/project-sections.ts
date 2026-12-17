/** Secciones del hub de un proyecto: todo lo del proyecto en un solo sitio. */
export const PROJECT_SECTIONS = [
  { id: "", label: "Resumen", ready: true },
  { id: "tareas", label: "Tareas", ready: true },
  { id: "facturacion", label: "Facturación", ready: false },
  { id: "github", label: "GitHub", ready: false },
  { id: "archivos", label: "Archivos", ready: false },
  { id: "correos", label: "Correos", ready: false },
  { id: "calendario", label: "Calendario", ready: false },
  { id: "infra", label: "Dominios y servidores", ready: false },
  { id: "apis", label: "APIs", ready: false },
  { id: "ia", label: "IA", ready: false },
  { id: "equipo", label: "Equipo", ready: false },
  { id: "actividad", label: "Actividad", ready: true },
  { id: "ajustes", label: "Ajustes", ready: true },
] as const;

export type ProjectSectionId = (typeof PROJECT_SECTIONS)[number]["id"];
