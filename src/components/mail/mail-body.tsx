"use client";
import { useMemo, useState } from "react";
import { ImageIcon } from "lucide-react";

/**
 * Muestra el HTML del correo en un iframe aislado (sin scripts).
 * Las imágenes remotas se bloquean hasta que el usuario las permite (evita píxeles de rastreo).
 */
export function MailBody({ html, text }: { html: string | null; text: string | null }) {
  const [images, setImages] = useState(false);
  const doc = useMemo(() => {
    const csp = `default-src 'none'; style-src 'unsafe-inline'; img-src data: cid:${images ? " https: http:" : ""}; font-src data:;`;
    const body = html ?? `<pre style="white-space:pre-wrap;font-family:inherit">${(text ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;")}</pre>`;
    return `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${csp}"><base target="_blank"><style>body{font-family:system-ui,sans-serif;font-size:14px;line-height:1.5;color:#111;background:#fff;margin:16px;word-wrap:break-word}img{max-width:100%;height:auto}</style></head><body>${body}</body></html>`;
  }, [html, text, images]);
  const hasRemote = !!html && /<img[^>]+src=["']?https?:/i.test(html);
  return (
    <div className="grid gap-2">
      {hasRemote && !images && (
        <button onClick={() => setImages(true)} className="flex w-fit items-center gap-1.5 rounded-md border border-border px-2 py-1 text-xs text-muted-foreground hover:bg-accent">
          <ImageIcon className="size-3.5" /> Mostrar imágenes
        </button>
      )}
      <iframe
        title="Contenido del correo"
        sandbox="allow-popups allow-popups-to-escape-sandbox"
        srcDoc={doc}
        className="min-h-[60vh] w-full rounded-lg border border-border bg-white"
      />
    </div>
  );
}
