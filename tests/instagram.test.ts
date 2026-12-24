import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { findKeyword, nextStep, parseName, parseWebhook, parseWhatsapp, startsFlow, TEXTS, validSignature, wantsStop, type FlowState } from "@/lib/instagram/flow";

const at = (step: FlowState["step"], extra: Partial<FlowState> = {}): FlowState => ({ step, retries: 0, answer: null, name: null, whatsapp: null, ...extra });

describe("palabras clave", () => {
  it("reconoce la palabra completa con mayúsculas, signos y acentos", () => {
    expect(findKeyword("WEB!!")).toBe("WEB");
    expect(findKeyword("quiero un crm 🙌")).toBe("CRM");
    expect(findKeyword("Automatización")).toBe("AUTOMATIZAR");
    expect(findKeyword("qué buen webinar")).toBeNull();
  });
  it("un DM largo no inicia el guion", () => {
    expect(startsFlow("quiero una web")).toBe("WEB");
    expect(startsFlow("hola Julio, la web que me hiciste el mes pasado no abre")).toBeNull();
  });
});

describe("guion", () => {
  it("pregunta, nombre, WhatsApp y aviso", () => {
    const a = nextStep(at("question"), "Tengo una ferretería, sin página");
    expect([a.state.step, a.reply]).toEqual(["name", TEXTS.askName]);
    const b = nextStep(a.state, "Me llamo Ana Pérez.");
    expect([b.state.step, b.state.name]).toEqual(["whatsapp", "Ana Pérez"]);
    expect(b.reply).toContain("Un gusto, Ana.");
    const c = nextStep(b.state, "829 555 0100");
    expect(c.state).toMatchObject({ step: "done", whatsapp: "+18295550100", answer: "Tengo una ferretería, sin página" });
    expect(c.notify).toBe("lead");
  });
  it("lo que se sale del guion pasa a Julio", () => {
    expect(nextStep(at("name"), "¿cuánto cuesta?")).toMatchObject({ state: { step: "human" }, reply: TEXTS.handoff, notify: "human" });
    expect(nextStep(at("question"), "")).toMatchObject({ state: { step: "human" }, notify: "human" });
    expect(nextStep(at("done"), "gracias")).toMatchObject({ reply: null, notify: "human" });
  });
  it("pide el número una segunda vez y luego avisa", () => {
    const a = nextStep(at("whatsapp", { name: "Ana" }), "el de siempre");
    expect([a.state.step, a.state.retries, a.reply]).toEqual(["whatsapp", 1, TEXTS.retryWhatsapp]);
    expect(nextStep(a.state, "no sé").state.step).toBe("human");
  });
  it("respeta a quien no quiere mensajes", () => {
    expect(wantsStop("No, gracias.")).toBe(true);
    const s = nextStep(at("name"), "cancelar");
    expect([s.state.step, s.reply]).toEqual(["stopped", TEXTS.stopped]);
    expect(nextStep(s.state, "hola")).toMatchObject({ reply: null, notify: null });
  });
  it("teléfonos y nombres", () => {
    expect(parseWhatsapp("mi número es (809) 555-0100")).toBe("+18095550100");
    expect(parseWhatsapp("+34 612 345 678")).toBe("+34612345678");
    expect(parseWhatsapp("1 829 555 0100")).toBe("+18295550100");
    expect(parseWhatsapp("5550100")).toBeNull();
    expect(parseName("soy Julio")).toBe("Julio");
    expect(parseName("8095550100")).toBeNull();
  });
});

describe("webhook", () => {
  it("valida la firma sobre el cuerpo exacto", () => {
    const sig = `sha256=${createHmac("sha256", "s3").update("{}").digest("hex")}`;
    expect(validSignature("{}", sig, "s3")).toBe(true);
    expect(validSignature("{ }", sig, "s3")).toBe(false);
    expect(validSignature("{}", null, "s3")).toBe(false);
    expect(validSignature("{}", sig, "")).toBe(false);
  });
  it("lee comentarios, mensajes y ecos, e ignora lo propio y otras cuentas", () => {
    const msg = (sender: string, recipient: string, message: object) => ({ sender: { id: sender }, recipient: { id: recipient }, timestamp: 1798080000000, message });
    const events = parseWebhook(
      {
        object: "instagram",
        entry: [
          { id: "ME", time: 1798080000, changes: [{ field: "comments", value: { id: "c1", text: "WEB", from: { id: "p1", username: "ana" } } }, { field: "comments", value: { id: "c2", text: "web", from: { id: "ME" } } }] },
          { id: "ME", time: 1798080000, messaging: [msg("p1", "ME", { mid: "m1", text: "hola" }), msg("ME", "p1", { mid: "m2", text: "eco", is_echo: true }), { sender: { id: "p1" }, recipient: { id: "ME" }, read: { mid: "m1" } }] },
          { id: "OTRA", time: 1798080000, messaging: [msg("p9", "OTRA", { mid: "m9", text: "x" })] },
        ],
      },
      "ME",
    );
    expect(events).toEqual([
      { type: "comment", id: "c1", text: "WEB", fromId: "p1", username: "ana", at: 1798080000000 },
      { type: "message", id: "m1", text: "hola", personId: "p1", echo: false, at: 1798080000000 },
      { type: "message", id: "m2", text: "eco", personId: "p1", echo: true, at: 1798080000000 },
    ]);
    expect(parseWebhook(null, "ME")).toEqual([]);
  });
});
