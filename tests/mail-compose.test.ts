import { expect, it } from "vitest";
import { renderMail } from "../src/lib/mail/compose";

it("preserva el formato, el texto alternativo y la firma literal", () => {
  const mail = renderMail("Hola", '<p><strong>Hola</strong><a href="https://example.org">Web</a></p>', 'A & <B>');
  expect(mail.text).toBe("Hola\n\n--\nA & <B>");
  expect(mail.html).toContain('<strong>Hola</strong><a href="https://example.org">Web</a>');
  expect(mail.html).toContain('A &amp; &lt;B&gt;');
});

it("descarta scripts, rastreadores, manejadores y enlaces ejecutables", () => {
  const mail = renderMail("", '<script>alert(1)</script><img src="https://tracker"><a onclick="alert(2)" href="javascript:alert(3)">Hola</a>');
  expect(mail.html).toContain("<a>Hola</a>");
  expect(mail.html).not.toMatch(/alert|tracker|script|onclick/);
});

it("escapa mensajes de texto sin editor", () => {
  expect(renderMail("<b>Hola</b>").html).toContain("&lt;b&gt;Hola&lt;/b&gt;");
});
