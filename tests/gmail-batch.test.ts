import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/integrations", () => ({ googleAccessToken: async () => "t" }));

const { gmailBatch } = await import("@/lib/mail/gmail");

describe("Gmail batch", () => {
  it("separa las respuestas y respeta el orden", async () => {
    const b = "batch_abc";
    const part = (i: number, status: string, body: string) =>
      `--${b}\r\nContent-Type: application/http\r\nContent-ID: <response-i${i}>\r\n\r\nHTTP/1.1 ${status}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${body}\r\n`;
    const text = part(1, "200 OK", '{"id":"b","payload":{"x":{"y":1}}}') + part(0, "200 OK", '{"id":"a"}') + part(2, "429 Too Many Requests", '{"error":{}}') + `--${b}--`;
    const fetchMock = vi.fn(async (_u: string, init: RequestInit) => {
      expect(String(init.body)).toContain("GET /gmail/v1/users/me/messages/a");
      return new Response(text, { headers: { "content-type": `multipart/mixed; boundary=${b}` } });
    });
    vi.stubGlobal("fetch", fetchMock);
    const r = await gmailBatch<{ id: string }>("t", ["/messages/a", "/messages/b", "/messages/c"]);
    expect(r.map((x) => x?.id ?? null)).toEqual(["a", "b", null]);
  });
});
