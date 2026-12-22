import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { SubmitButton } from "@/components/ui/submit";

const status = vi.hoisted(() => ({ pending: false }));
vi.mock("react-dom", async (original) => ({
  ...(await original<typeof import("react-dom")>()),
  useFormStatus: () => status,
}));

it.each([
  [true, false, true],
  [false, true, true],
  [false, false, false],
])("pending=%s disabled=%s bloquea=%s", (pending, disabled, blocked) => {
  status.pending = pending;
  const html = renderToStaticMarkup(createElement(SubmitButton, { disabled }, "Enviar"));
  // Arc bloquea el envío en curso con aria-disabled (y su spinner); deshabilitado a mano usa disabled.
  expect(html.includes('disabled=""') || html.includes('aria-disabled="true"')).toBe(blocked);
  expect(html.includes("Procesando")).toBe(pending);
});
