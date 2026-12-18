"use client";
import { useState, type Dispatch, type SetStateAction } from "react";
import { Paperclip } from "lucide-react";

export function ComposeTools({ text, setText, busy }: { text: string; setText: Dispatch<SetStateAction<string>>; busy: boolean }) {
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  return <div className="flex flex-wrap items-center gap-2 px-3 pb-2 text-xs text-muted-foreground">
    <label className="relative flex cursor-pointer items-center gap-1 rounded-lg border px-2 py-2 focus-within:ring-2">
      <Paperclip className="size-4"/>{loading ? "Leyendo…" : "Insertar texto"}
      <input type="file" className="absolute inset-0 w-full cursor-pointer opacity-0" accept=".txt,.md,.csv,.json" disabled={busy || loading}
        onChange={async e => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (!file) return;
          setError("");
          if (!/\.(txt|md|csv|json)$/i.test(file.name) || file.size > 160000) return setError("Elige TXT, Markdown, CSV o JSON de hasta 160 KB.");
          setLoading(true);
          try {
            const block = "\n\nArchivo " + file.name + "\n" + await file.text();
            if (text.length + block.length > 40000) setError("El contenido supera los 40 000 caracteres disponibles.");
            else setText(previous => previous + block);
          } catch { setError("No se pudo leer el archivo."); }
          finally { setLoading(false); }
        }} />
    </label>
    <select aria-label="Comandos" className="max-w-full rounded-lg border bg-background p-2" disabled={busy} value="" onChange={e => setText(e.target.value + "\n" + text)}>
      <option value="" disabled>Comandos</option>
      <option value="Resume en cinco puntos el siguiente contenido.">Resumir</option>
      <option value="Extrae tareas con responsable y fecha cuando estén indicados.">Extraer tareas</option>
      <option value="Organiza la información en una tabla Markdown.">Crear tabla</option>
    </select>
    {text.includes("\n\nArchivo ") && <p className="basis-full">El contenido insertado se compartirá con el proveedor al enviar. Revísalo antes.</p>}
    {text.length > 30000 && <span>{text.length.toLocaleString("es-DO")} / 40 000</span>}
    {(error || text.length > 40000) && <p role="alert" className="basis-full text-destructive">{error || "Acorta el mensaje para enviarlo."}</p>}
  </div>;
}
