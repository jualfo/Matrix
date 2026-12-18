import { createHmac } from "node:crypto";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/db", () => ({ db: () => ({}), schema: {} }));
vi.mock("@/lib/vault", () => ({ open: (s: string) => s, seal: (s: string) => s }));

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

describe("DNS GoDaddy", async () => {
  const { cleanRecord, recordKey } = await import("@/lib/dns/godaddy");
  it("normaliza registros", () => {
    expect(cleanRecord({ type: "A", name: "@", data: "1.2.3.4", ttl: 300 })).toEqual({ data: "1.2.3.4", ttl: 600 });
    expect(cleanRecord({ type: "MX", name: "@", data: "mx.x.com", ttl: 3600 })).toEqual({ data: "mx.x.com", ttl: 3600, priority: 10 });
    expect(recordKey({ type: "TXT", name: "@", data: "v=spf1" })).toBe("TXT|@|v=spf1");
  });
});

import { amountInWords, integerToWords } from "@/lib/billing/words";
describe("monto en letras", () => {
  it("escribe montos como en las facturas", () => {
    expect(amountInWords(40000)).toBe("Cuarenta mil pesos dominicanos con 00/100");
    expect(amountInWords(1)).toBe("Un peso dominicano con 00/100");
    expect(amountInWords(21500.5)).toBe("Veintiún mil quinientos pesos dominicanos con 50/100");
    expect(amountInWords(1_000_000)).toBe("Un millón de pesos dominicanos con 00/100");
    expect(integerToWords(2_345_678)).toBe("dos millones trescientos cuarenta y cinco mil seiscientos setenta y ocho");
    expect(amountInWords(100, "USD")).toBe("Cien dólares estadounidenses con 00/100");
  });
});
