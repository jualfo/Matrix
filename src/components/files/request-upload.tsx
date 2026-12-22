"use client";
import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Circle, FileText, Trash2 } from "lucide-react";
import { FileDropzone, formatFileSize } from "@/components/arc/file-dropzone/file-dropzone";
import { Button } from "@/components/ui/button";

type Uploaded = { id: string; name: string; size: number; item: string };
const ACCEPT = ".pdf,.png,.jpg,.jpeg,.webp,.heic,.heif,.gif,.tif,.tiff,.bmp,.doc,.docx,.xls,.xlsx,.csv,.ppt,.pptx,.odt,.ods,.odp,.rtf,.txt,.zip,.rar,.7z,.xml,.json,.mp4,.mov,.mp3,.m4a,.wav";

/** Página pública: una zona para cada documento pedido, otra para «otros», y el botón de terminar. */
export function RequestUpload({ token, items, uploaded, maxMb, completed }: { token: string; items: string[]; uploaded: Uploaded[]; maxMb: number; completed: boolean }) {
  const router = useRouter();
  const [round, setRound] = useState(0);
  const inFlight = useRef(0);
  const [error, setError] = useState("");
  const [done, setDone] = useState<null | string[]>(completed ? [] : null);
  const [pending, start] = useTransition();
  const slots = [...items, ""];

  const upload = (item: string) => async ({ file }: { file?: File }, { signal, onProgress }: { signal: AbortSignal; onProgress: (n: number) => void }) => {
    if (!file?.size) throw new Error("El archivo está vacío.");
    inFlight.current++;
    try {
      const fd = new FormData();
      fd.set("file", file);
      fd.set("item", item);
      const res = await fetch(`/api/subir/${token}`, { method: "POST", body: fd, signal });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "No se pudo subir el archivo");
      onProgress(100);
    } finally {
      inFlight.current--;
      // Cuando terminan todas las subidas, la lista de abajo pasa a ser la del servidor.
      if (inFlight.current === 0)
        setTimeout(() => {
          setRound((n) => n + 1);
          router.refresh();
        }, 900);
    }
  };

  const remove = (id: string) =>
    start(async () => {
      setError("");
      const res = await fetch(`/api/subir/${token}?file=${encodeURIComponent(id)}`, { method: "DELETE" });
      if (!res.ok) setError((await res.json().catch(() => ({}))).error || "No se pudo quitar");
      router.refresh();
    });

  const finish = () =>
    start(async () => {
      setError("");
      const res = await fetch(`/api/subir/${token}/listo`, { method: "POST" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) return setError(data.error || "No se pudo enviar");
      setDone(data.missing ?? []);
      router.refresh();
    });

  return (
    <div className="grid gap-4">
      {slots.map((item) => {
        const mine = uploaded.filter((u) => u.item === item);
        const got = mine.length > 0;
        return (
          <section key={item || "otros"} className="grid gap-3 rounded-[var(--radius-panel)] border border-border bg-[var(--surface,#fff)] p-4">
            <div className="flex items-start gap-2">
              {item ? got ? <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-[var(--success,#15803d)]" aria-label="Recibido" /> : <Circle className="mt-0.5 size-5 shrink-0 text-[var(--text-secondary)]" aria-label="Pendiente" /> : <FileText className="mt-0.5 size-5 shrink-0 text-[var(--text-secondary)]" />}
              <div className="min-w-0">
                <h2 className="font-medium">{item || (items.length ? "Otros documentos (opcional)" : "Tus documentos")}</h2>
                {!item && items.length > 0 && <p className="text-sm text-[var(--text-secondary)]">Cualquier otro archivo que quieras enviarnos.</p>}
              </div>
            </div>
            {mine.length > 0 && (
              <ul className="grid gap-1">
                {mine.map((u) => (
                  <li key={u.id} className="flex items-center gap-2 rounded-md bg-[var(--surface-muted,#f5f7f8)] px-3 py-2 text-sm">
                    <FileText className="size-4 shrink-0 text-[var(--text-secondary)]" />
                    <span className="min-w-0 flex-1 truncate">{u.name}</span>
                    <span className="text-xs text-[var(--text-secondary)]">{formatFileSize(u.size)}</span>
                    <Button size="icon-sm" variant="ghost" aria-label={`Quitar ${u.name}`} disabled={pending} onClick={() => remove(u.id)}>
                      <Trash2 />
                    </Button>
                  </li>
                ))}
              </ul>
            )}
            <FileDropzone
              key={`${item}-${round}`}
              accept={ACCEPT}
              maxFiles={20}
              label={got ? "Añadir otro archivo" : "Subir archivo"}
              description="Arrastra el archivo aquí o pulsa para elegirlo"
              dropLabel="Suelta para subir"
              note={`PDF, fotos, Word, Excel, ZIP… hasta ${maxMb} MB cada uno`}
              onUpload={upload(item)}
            />
          </section>
        );
      })}
      {error && <p className="text-sm text-[var(--danger,#b91c1c)]" role="alert">{error}</p>}
      {done ? (
        <div className="rounded-[var(--radius-panel)] border border-border bg-[var(--surface,#fff)] p-5 text-center">
          <CheckCircle2 className="mx-auto mb-2 size-8 text-[var(--success,#15803d)]" />
          <p className="font-semibold">¡Gracias! Recibimos tus documentos.</p>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">{done.length ? `Aún faltan: ${done.join(", ")}. Puedes subirlos aquí mismo cuando los tengas.` : "Si subes algo más, pulsa el botón otra vez para avisarnos."}</p>
          <Button className="mt-3" variant="outline" disabled={pending || !uploaded.length} onClick={finish}>
            Avisar que subí más documentos
          </Button>
        </div>
      ) : (
        <Button size="lg" disabled={pending || !uploaded.length} loading={pending} onClick={finish}>
          Ya subí todo, enviar
        </Button>
      )}
    </div>
  );
}
