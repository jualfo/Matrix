"use client";
import { useState } from "react";
import { Check, Copy, Download } from "lucide-react";
import { Button } from "@/components/ui/button";

export function BackupCodes({ codes }: { codes: string[] }) {
  const [copied, setCopied] = useState(false);
  const text = `Códigos de respaldo de Matrix\nCada código sirve una sola vez.\n\n${codes.join("\n")}\n`;
  return (
    <div className="grid gap-3">
      <p className="text-xs text-muted-foreground">
        Guarda estos códigos en un lugar seguro. Sirven para entrar si pierdes el teléfono y cada uno funciona una sola vez.
        No volveremos a mostrarlos.
      </p>
      <div className="grid grid-cols-2 gap-1.5 rounded-lg border border-border bg-muted/40 p-3 font-mono text-xs">
        {codes.map((c) => (
          <span key={c}>{c}</span>
        ))}
      </div>
      <div className="flex gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => {
            navigator.clipboard.writeText(codes.join("\n"));
            setCopied(true);
          }}
        >
          {copied ? <Check /> : <Copy />} Copiar
        </Button>
        <Button type="button" variant="outline" size="sm" asChild>
          <a href={`data:text/plain;charset=utf-8,${encodeURIComponent(text)}`} download="matrix-codigos-respaldo.txt">
            <Download /> Descargar
          </a>
        </Button>
      </div>
    </div>
  );
}
