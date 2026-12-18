"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";

export function HistoryImporter() {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const send = async (f: File | undefined) => {
    if (!f) return;
    setBusy(true);
    setMsg(null);
    const fd = new FormData();
    fd.set("file", f);
    const res = await fetch("/api/ia/import", { method: "POST", body: fd });
    const j = (await res.json().catch(() => ({}))) as { error?: string; source?: string; added?: number; updated?: number; messages?: number };
    setBusy(false);
    if (!res.ok) setMsg({ ok: false, text: j.error ?? "No se pudo importar" });
    else {
      setMsg({ ok: true, text: `${j.source}: ${j.added} conversaciones nuevas, ${j.updated} actualizadas (${j.messages?.toLocaleString("es-DO")} mensajes).` });
      router.refresh();
    }
    if (input.current) input.current.value = "";
  };
  return (
    <div className="grid gap-3">
      <input ref={input} type="file" accept=".zip,.json" className="hidden" onChange={(e) => send(e.target.files?.[0])} />
      <Button onClick={() => input.current?.click()} disabled={busy} className="w-fit">
        {busy ? <Loader2 className="animate-spin" /> : <Upload />} {busy ? "Importando… (puede tardar)" : "Subir exportación (.zip o .json)"}
      </Button>
      {msg && <p className={`text-xs ${msg.ok ? "text-success" : "text-destructive"}`}>{msg.text}</p>}
    </div>
  );
}
