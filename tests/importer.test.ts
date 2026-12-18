import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/db", () => ({ db: () => ({}), schema: {} }));

const { parseClaude, parseChatGpt, parseGemini } = await import("@/lib/ai/importer");

describe("importar historial", () => {
  it("claude.ai", () => {
    const r = parseClaude([
      { uuid: "u1", name: "Plan", created_at: "2026-01-01T10:00:00Z", updated_at: "2026-01-01T11:00:00Z", chat_messages: [{ sender: "human", text: "Hola", created_at: "2026-01-01T10:00:00Z" }, { sender: "assistant", text: "", content: [{ type: "text", text: "¡Hola!" }], created_at: "2026-01-01T10:00:05Z" }] },
      { uuid: "u2", name: "", chat_messages: [] },
    ]);
    expect(r).toHaveLength(1);
    expect(r[0].externalId).toBe("claude:u1");
    expect(r[0].messages.map((m) => [m.role, m.content])).toEqual([["user", "Hola"], ["assistant", "¡Hola!"]]);
  });
  it("ChatGPT sigue la rama actual del árbol", () => {
    const r = parseChatGpt([
      {
        conversation_id: "c1",
        title: "T",
        create_time: 1700000000,
        current_node: "c",
        mapping: {
          root: { parent: null, message: null },
          a: { parent: "root", message: { author: { role: "user" }, content: { content_type: "text", parts: ["pregunta"] }, create_time: 1700000001 } },
          x: { parent: "a", message: { author: { role: "assistant" }, content: { content_type: "text", parts: ["rama vieja"] } } },
          c: { parent: "a", message: { author: { role: "assistant" }, content: { content_type: "text", parts: ["respuesta"] }, metadata: { model_slug: "gpt-5" } } },
        },
      },
    ]);
    expect(r[0].messages.map((m) => m.content)).toEqual(["pregunta", "respuesta"]);
    expect(r[0].model).toBe("gpt-5");
  });
  it("Gemini agrupa por día", () => {
    const r = parseGemini([
      { header: "Gemini Apps", title: "Prompted ¿Qué hora es?", time: "2026-02-01T15:00:00Z", safeHtmlItem: [{ html: "<p>Son las <b>11</b></p>" }] },
      { header: "Gemini Apps", title: "Prompted Otra", time: "2026-02-01T16:00:00Z" },
    ]);
    expect(r).toHaveLength(1);
    expect(r[0].messages.map((m) => m.content)).toEqual(["¿Qué hora es?", "Son las 11", "Otra"]);
  });
});
