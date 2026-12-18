import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/db", () => ({ db: () => ({}), schema: new Proxy({}, { get: () => new Proxy({}, { get: () => ({}) }) }) }));
vi.mock("@/lib/vault", () => ({ open: (s: string) => s, seal: (s: string) => s }));
vi.mock("@/lib/integrations", () => ({ googleAccessToken: async () => "t" }));

const { toolList } = await import("@/lib/mcp/server");

describe("MCP", () => {
  it("expone herramientas con esquema JSON válido", () => {
    const tools = toolList();
    expect(tools.length).toBeGreaterThan(15);
    for (const t of tools) {
      expect(t.name).toMatch(/^[a-z_]+$/);
      expect(t.inputSchema.type).toBe("object");
    }
    const set = tools.find((t) => t.name === "dns_set")!;
    expect(set.annotations.readOnlyHint).toBe(false);
    expect(JSON.stringify(set.inputSchema)).toContain("values");
    const create = tools.find((t) => t.name === "project_create")!;
    expect(create.annotations.readOnlyHint).toBe(false);
    expect(JSON.stringify(create.inputSchema)).toContain("clientRnc");
    expect(tools.some((t) => t.name === "project_update")).toBe(true);
  });
});
