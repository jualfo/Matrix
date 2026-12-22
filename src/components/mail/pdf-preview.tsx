"use client";
import { useEffect, useRef, useState } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";

export function PdfPreview({ href }: { href: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [doc, setDoc] = useState<PDFDocumentProxy>();
  const [page, setPage] = useState(1);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let stopped = false;
    let dispose: (() => void) | undefined;
    async function load() {
      const pdf = await import("pdfjs-dist");
      if (stopped) return;
      pdf.GlobalWorkerOptions.workerSrc = "/api/correo/pdf-worker?v=" + pdf.version;
      const task = pdf.getDocument({ url: href, maxImageSize: 16000000 });
      dispose = () => { void task.destroy(); };
      const result = await task.promise;
      if (!stopped) setDoc(result);
    }
    load().catch(() => { if (!stopped) setFailed(true); });
    return () => { stopped = true; dispose?.(); };
  }, [href]);
  useEffect(() => {
    if (!doc) return;
    let stopped = false;
    let cancel: (() => void) | undefined;
    doc.getPage(page).then(async sheet => {
      const el = canvas.current;
      if (stopped || !el) return;
      const base = sheet.getViewport({ scale: 1 });
      const viewport = sheet.getViewport({ scale: Math.min(1500 / base.width, 2200 / base.height) });
      el.width = viewport.width;
      el.height = viewport.height;
      const task = sheet.render({ canvas: el, viewport });
      cancel = () => task.cancel();
      await task.promise;
    }).catch(() => { if (!stopped) setFailed(true); });
    return () => { stopped = true; cancel?.(); };
  }, [doc, page]);
  if (failed) return <p role="alert" className="p-3 text-xs">No se pudo mostrar el PDF. Puedes descargarlo arriba.</p>;
  if (!doc) return <p role="status" className="p-3 text-xs">Abriendo PDF…</p>;
  return <div className="p-2">
    {doc.numPages > 1 && <div className="flex items-center justify-center gap-3 text-xs">
      <Button variant="ghost" size="icon" aria-label="Página anterior" disabled={page === 1} onClick={() => setPage(page - 1)}><ChevronLeft /></Button>
      <span aria-live="polite">{page} / {doc.numPages}</span>
      <Button variant="ghost" size="icon" aria-label="Página siguiente" disabled={page === doc.numPages} onClick={() => setPage(page + 1)}><ChevronRight /></Button>
    </div>}
    <canvas ref={canvas} className="mx-auto h-auto max-w-full rounded-md" aria-label={`Página ${page}`} />
  </div>;
}
