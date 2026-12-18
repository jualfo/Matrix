import { z } from "zod";

export const widgets = { stats: "Indicadores", links: "Accesos rápidos", deadlines: "Plazos y vencidas", agenda: "Próximas entregas", activity: "Actividad" };
export const accents = { verde: "#16a36d", azul: "#3984ed", violeta: "#9863ed", naranja: "#e87c26" };
export type Widget = keyof typeof widgets;
const ids = Object.keys(widgets) as [Widget, ...Widget[]];
export const panelSchema = z.object({
  order: z.array(z.enum(ids)).length(ids.length).refine(a => new Set(a).size === ids.length),
  hidden: z.array(z.enum(ids)).max(ids.length - 1),
  shortcuts: z.array(z.string().min(1).max(40)).max(8).refine(a => new Set(a).size === a.length),
  accent: z.enum(["verde","azul","violeta","naranja"]),
  compact: z.boolean(),
  font: z.enum(["normal","system","large"]),
});
export type Panel = z.infer<typeof panelSchema>;
export const defaults: Panel = { order: ids, hidden: [], shortcuts: ["correo","proyectos","calendario","ia"], accent: "verde", compact: false, font: "normal" };

export function moveWidget(order: Widget[], index: number, delta: number) {
  const result = [...order];
  if (index >= 0 && index < order.length && index + delta >= 0 && index + delta < order.length)
    result.splice(index + delta, 0, ...result.splice(index, 1));
  return result;
}
