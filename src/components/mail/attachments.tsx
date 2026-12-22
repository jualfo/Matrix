"use client";
import { PdfPreview } from "./pdf-preview";
import { Download, Eye, FileText, ImageIcon, Paperclip } from "lucide-react";
import type { MailAttachment } from "@/lib/mail/types";
import { useState } from "react";
import { Button } from "@/components/ui/button";

export function Attachments({ id, files }: { id: string; files: MailAttachment[] }) {
  const [preview, setPreview] = useState<string>();
  return <div className="grid min-w-0 grid-cols-1 gap-2">
    {files.map(file => {
      const href = "/api/correo/adjunto?" + new URLSearchParams({ id, att: file.id });
      const pdf = file.mimeType.toLowerCase() === "application/pdf" || /\.pdf$/i.test(file.filename);
      const image = /^image\/(png|jpeg|gif|webp|avif)$/i.test(file.mimeType);
      const Icon = pdf ? FileText : image ? ImageIcon : Paperclip;
      const visible = preview === file.id;
      return <div key={file.id} className="min-w-0 rounded-xl border border-border bg-muted/20">
        <div className="flex items-center gap-2 px-3 py-2 text-xs">
          <Icon className="size-5 shrink-0 text-brand" />
          <a href={href} download className="grid min-w-0 flex-1 gap-1 hover:underline">
            <span className="line-clamp-2 font-medium [overflow-wrap:anywhere]" title={file.filename}>{file.filename}</span>
            <span className="flex items-center gap-1 text-muted-foreground"><Download className="size-3"/>Descargar · {Math.max(1, Math.round(file.size / 1024))} KB</span>
          </a>
          {(pdf || image) &&
            <Button variant="outline" size="icon" type="button" aria-expanded={visible} aria-label={`${visible ? "Ocultar" : "Ver"} ${file.filename}`}
              className="shrink-0" onClick={() => setPreview(visible ? undefined : file.id)}><Eye className="size-4"/></Button>}
        </div>
        {visible && pdf && <PdfPreview href={href} />}
        {visible && !pdf && <picture className="block p-2">
          <img src={href} alt={file.filename} className="mx-auto max-h-[55dvh] max-w-full rounded-lg object-contain" />
        </picture>}
      </div>;
    })}
  </div>;
}
