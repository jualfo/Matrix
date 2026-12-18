"use client";
import { useMemo, useSyncExternalStore } from "react";
import { ImageIcon } from "lucide-react";

const preference = "matrix.mail.remote-images";
let fallback = true;
function subscribe(listener: () => void) {
  window.addEventListener("storage", listener);
  window.addEventListener(preference, listener);
  return () => {
    window.removeEventListener("storage", listener);
    window.removeEventListener(preference, listener);
  };
}
function enabled() {
  try { return localStorage.getItem(preference) !== "off"; } catch { return fallback; }
}
function toggle() {
  fallback = !enabled();
  try { localStorage.setItem(preference, fallback ? "on" : "off"); } catch { /* Solo en memoria. */ }
  window.dispatchEvent(new Event(preference));
}

export function MailBody({ html, text }: { html: string | null; text: string | null }) {
  const images = useSyncExternalStore(subscribe, enabled, () => false);
  const doc = useMemo(() => {
    const csp = `default-src 'none'; style-src 'unsafe-inline'; img-src data: cid:${images ? " https:" : ""}; font-src data:;`;
    const body = html ?? `<pre style="white-space:pre-wrap;font-family:inherit">${(text ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;")}</pre>`;
    return `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${csp}"><meta name="referrer" content="no-referrer"><base target="_blank"><style>body{font-family:system-ui,sans-serif;font-size:14px;line-height:1.5;color:#111;background:#fff;margin:16px;overflow-wrap:anywhere}table{max-width:100%!important}img{max-width:100%!important;height:auto!important}</style></head><body>${body}</body></html>`;
  }, [html, text, images]);
  const hasRemote = !!html && /(?:src(?:set)?\s*=|url\()[^>]*https:/i.test(html);
  return (
    <div className="grid min-w-0 grid-cols-1 gap-2">
      {hasRemote && (
        <button type="button" aria-pressed={images} onClick={toggle} className="flex w-fit items-center gap-1.5 rounded-md border border-border px-2 py-1 text-xs text-muted-foreground hover:bg-accent">
          <ImageIcon className="size-3.5" /> {images ? "Bloquear imágenes externas" : "Cargar imágenes automáticamente"}
        </button>
      )}
      <iframe
        title="Contenido del correo"
        sandbox="allow-popups allow-popups-to-escape-sandbox"
        referrerPolicy="no-referrer"
        srcDoc={doc}
        className="min-h-[60vh] w-full rounded-lg border border-border bg-white"
      />
    </div>
  );
}
