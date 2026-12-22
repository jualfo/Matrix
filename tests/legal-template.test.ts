import { expect, it } from "vitest";
import { DEMO_TEMPLATES } from "@/lib/legal/demo-templates";
import { baseContext, prefill } from "@/lib/legal/context";
import { BLANK, blocksOf, fillTemplate, longDate, missingFields, placeholders } from "@/lib/legal/template";

const provider = { razonSocial: "Julio Alfonso Jiménez Salazar", rnc: "40224032645", direccion: "Santo Domingo", correo: "julio@example.com", telefono: "8090000000" };
const client = { name: "David Mercedes", rnc: null, kind: "person", address: "Santo Domingo Norte", email: "david@example.com", phone: null, contactName: null, currency: "USD" };

it("rellena campos, condicionales y montos con su moneda", () => {
  const out = fillTemplate("Precio {{precio}} el {{fecha}}.{{#si extra}} Extra: {{extra}}.{{/si}} {{falta}}", { precio: "1500", fecha: "2026-12-22", moneda: "USD", extra: "" }, [
    { key: "precio", label: "Precio", type: "money", step: "x" },
    { key: "fecha", label: "Fecha", type: "date", step: "x" },
    { key: "extra", label: "Extra", type: "text", step: "x" },
  ]);
  expect(out).toContain("US$");
  expect(out).toContain("1,500.00");
  expect(out).toContain("22 de diciembre de 2026");
  expect(out).not.toContain("Extra:");
  expect(out).toContain(BLANK);
  expect(longDate("2027-01-05")).toBe("5 de enero de 2027");
});

it("las plantillas DEMO solo usan campos de su cuestionario o del contexto", () => {
  const ctxKeys = new Set(Object.keys(baseContext(provider, client, { name: "x", domain: null, description: null }, "2026-12-22")));
  for (const t of DEMO_TEMPLATES) {
    const keys = new Set(t.fields.map((f) => f.key));
    expect(placeholders(t.body).filter((k) => !keys.has(k) && !ctxKeys.has(k))).toEqual([]);
  }
});

it("una plantilla DEMO completa queda sin espacios en blanco", () => {
  const t = DEMO_TEMPLATES[0];
  const ctx = baseContext({ ...provider }, { ...client, rnc: "40200000001" }, { name: "Web de David", domain: "david.com", description: null }, "2026-12-22");
  const data = prefill(t.fields, ctx, { representante: "David Mercedes", alcance: "Sitio web de 5 páginas\nPanel de contenido", precio: "500", fecha_inicio: "2027-01-05" });
  expect(missingFields(t.fields, data)).toEqual([]);
  const body = fillTemplate(t.body, { ...ctx, ...data }, t.fields);
  expect(body).not.toContain(BLANK);
  expect(body).toContain("**David Mercedes**");
  expect(body).toContain("- Sitio web de 5 páginas");
  expect(blocksOf(body)[0]).toEqual({ kind: "title", text: "Contrato de servicios de desarrollo web" });
});
