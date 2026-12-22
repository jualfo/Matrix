"use client";

import { useState } from "react";
import { FileCheck2, FileX2, Upload } from "lucide-react";

/** Calcula en el navegador el SHA-256 del PDF que sube la persona (no se envía a ningún lado) y lo compara. */
export function HashCheck({ original, final }: { original: string | null; final: string | null }) {
  const [result, setResult] = useState<{ name: string; hash: string; match: "final" | "original" | null } | null>(null);
  const [busy, setBusy] = useState(false);
  const check = async (file: File) => {
    setBusy(true);
    const digest = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
    const hash = [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
    setResult({ name: file.name, hash, match: hash === final ? "final" : hash === original ? "original" : null });
    setBusy(false);
  };
  return (
    <div className="grid gap-3">
      <label className="flex cursor-pointer flex-col items-center gap-2 rounded-xl border border-dashed border-zinc-300 bg-zinc-50 p-6 text-center hover:bg-zinc-100">
        <Upload className="size-6 text-zinc-500" />
        <span className="text-sm font-medium text-zinc-800">{busy ? "Comprobando…" : "Sube tu copia del contrato en PDF"}</span>
        <span className="text-xs text-zinc-500">Se revisa en tu navegador; el archivo no sale de tu equipo.</span>
        <input
          type="file"
          accept="application/pdf"
          className="sr-only"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void check(f);
          }}
        />
      </label>
      {result && (
        <div className={`flex gap-3 rounded-xl p-4 ${result.match ? "bg-emerald-50 text-emerald-900" : "bg-red-50 text-red-900"}`}>
          {result.match ? <FileCheck2 className="size-5 shrink-0" /> : <FileX2 className="size-5 shrink-0" />}
          <div className="min-w-0 text-sm">
            <p className="font-semibold">
              {result.match === "final" ? "Es la copia final aceptada, sin cambios." : result.match === "original" ? "Es el contrato tal como se envió a aceptar, sin cambios." : "Este archivo no coincide con el contrato."}
            </p>
            <p className="mt-1 break-all text-xs opacity-80">
              {result.name} · SHA-256 {result.hash}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
