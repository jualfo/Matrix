import { createHmac } from "node:crypto";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/db", () => ({ db: () => ({}), schema: {} }));

const { matches, sign } = await import("@/lib/dev/webhooks");
const { cleanFolder, cleanName, previewKind } = await import("@/lib/files/storage");
const { lastMonths, monthEnd } = await import("@/lib/finance/data");

describe("webhooks", () => {
  it("filtra eventos con comodines", () => {
    expect(matches(["*"], "task.created")).toBe(true);
    expect(matches(["task.*"], "task.created")).toBe(true);
    expect(matches(["task.*"], "invoice.paid")).toBe(false);
    expect(matches(["invoice.paid"], "invoice.paid")).toBe(true);
  });
  it("firma HMAC-SHA256", () => {
    expect(sign("s", "{}")).toContain(createHmac("sha256", "s").update("{}").digest("hex"));
  });
});

describe("archivos", () => {
  it("limpia carpetas y nombres", () => {
    expect(cleanFolder("../../etc//passwd/")).toBe("etc/passwd");
    expect(cleanFolder("Diseños/v2")).toBe("Diseños/v2");
    expect(cleanName("../secreto.txt")).toBe("_secreto.txt");
  });
  it("vista previa segura", () => {
    expect(previewKind("a.svg", "image/svg+xml")).toBe(null);
    expect(previewKind("a.ts", "application/octet-stream")).toBe("text");
    expect(previewKind("a.pdf", "application/pdf")).toBe("pdf");
  });
});

describe("finanzas", () => {
  it("meses", () => {
    expect(lastMonths("2026-02-10", 3)).toEqual(["2025-12", "2026-01", "2026-02"]);
    expect(monthEnd("2028-02")).toBe("2028-02-29");
  });
});
