"use client";
import { useState, useTransition } from "react";
import { Check, Copy, Loader2, Sparkles } from "lucide-react";
import { aiReleaseNotes } from "@/lib/actions/github";
import { Button } from "@/components/ui/button";

/** Notas de versión redactadas por la IA a partir de los commits. Se copian; no se publican solas. */
export function ReleaseNotesAI({ repo, hasRelease }: { repo: string; hasRelease: boolean }) {
  const [days, setDays] = useState(hasRelease ? 0 : 14);
  const [md, setMd] = useState("");
  const [info, setInfo] = useState("");
  const [copied, setCopied] = useState(false);
  const [pending, start] = useTransition();
  return (
    <div className="grid gap-2 border-t border-border pt-3 md:col-span-2">
      <div className="flex flex-wrap items-center gap-2">
        <p className="text-xs font-medium">Notas de versión con IA</p>
        <select value={days} onChange={(e) => setDays(Number(e.target.value))} className="h-8 rounded-md border border-border bg-background px-2 text-xs" aria-label="Periodo">
          {hasRelease && <option value={0}>Desde la última release</option>}
          <option value={7}>Últimos 7 días</option>
          <option value={14}>Últimos 14 días</option>
          <option value={30}>Últimos 30 días</option>
        </select>
        <Button
          size="sm"
          variant="outline"
          className="ml-auto"
          disabled={pending}
          onClick={() =>
            start(async () => {
              setInfo("");
              const r = await aiReleaseNotes(repo, days || undefined);
              if (r.error) return setInfo(r.error);
              setMd(r.markdown ?? "");
              setInfo(`${r.count} commits desde ${r.since?.slice(0, 10)}. Revisa el texto antes de compartirlo.`);
            })
          }
        >
          {pending ? <Loader2 className="animate-spin" /> : <Sparkles />} Redactar
        </Button>
      </div>
      {info && <p className="text-[11px] text-muted-foreground">{info}</p>}
      {md && (
        <div className="relative">
          <textarea value={md} onChange={(e) => setMd(e.target.value)} rows={Math.min(18, md.split("\n").length + 1)} className="w-full rounded-md border border-border bg-muted/30 p-3 font-mono text-xs" aria-label="Notas de versión" />
          <Button
            size="sm"
            variant="ghost"
            className="absolute right-2 top-2"
            onClick={async () => {
              await navigator.clipboard.writeText(md);
              setCopied(true);
              setTimeout(() => setCopied(false), 2000);
            }}
          >
            {copied ? <Check /> : <Copy />} {copied ? "Copiado" : "Copiar"}
          </Button>
        </div>
      )}
    </div>
  );
}
