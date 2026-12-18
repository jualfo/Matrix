"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";

export function Uploader({ projectId, folder }: { projectId: string; folder: string }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [drag, setDrag] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send(list: FileList | null) {
    if (!list?.length) return;
    setBusy(true);
    setError(null);
    const fd = new FormData();
    fd.set("projectId", projectId);
    fd.set("folder", folder);
    for (const f of Array.from(list)) fd.append("file", f);
    const res = await fetch("/api/archivos", { method: "POST", body: fd });
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    setBusy(false);
    if (!res.ok) setError(data.error ?? "No se pudo subir");
    else router.refresh();
    if (input.current) input.current.value = "";
  }

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setDrag(true);
      }}
      onDragLeave={() => setDrag(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDrag(false);
        send(e.dataTransfer.files);
      }}
      className={`grid place-items-center gap-2 rounded-xl border border-dashed p-6 text-center text-sm transition ${drag ? "border-primary bg-primary/5" : "border-border"}`}
    >
      <input ref={input} type="file" multiple className="hidden" onChange={(e) => send(e.target.files)} />
      <p className="text-muted-foreground">Arrastra archivos aquí{folder ? ` (a «${folder}»)` : ""}</p>
      <Button size="sm" variant="outline" disabled={busy} onClick={() => input.current?.click()}>
        {busy ? <Loader2 className="animate-spin" /> : <Upload />} Elegir archivos
      </Button>
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}
