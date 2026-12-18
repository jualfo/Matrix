"use client";

import { useState, useTransition } from "react";
import { ThemeSwitch, type Theme } from "@/components/arc/theme-switch/theme-switch";
import Toast from "@/components/arc/toast/toast";
import { setTheme } from "@/lib/actions/settings";

export function ThemePicker({ current }: { current: Theme }) {
  const [pending, start] = useTransition();
  const [previous, setPrevious] = useState<Theme | null>(null);
  const [failed, setFailed] = useState(false);
  const dark = current === "dark";

  function change(next: Theme, undo = false) {
    if (pending) return;
    setFailed(false);
    setPrevious(null);
    start(async () => {
      try {
        await setTheme(next);
        if (!undo) setPrevious(current);
      } catch {
        setFailed(true);
      }
    });
  }

  return (
    <div className="grid gap-3">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="font-medium">Tema {dark ? "oscuro" : "claro"}</p>
          <p className="text-xs text-muted-foreground" role="status">
            {pending ? "Guardando…" : "Se aplica a todos los módulos."}
          </p>
        </div>
        <fieldset disabled={pending}>
          <ThemeSwitch theme={current} label="Tema oscuro" onThemeChange={next => change(next)} />
        </fieldset>
      </div>
      {failed && <p role="alert">No se pudo guardar el tema. Inténtalo de nuevo.</p>}
      {previous && previous !== current && (
        <div className="fixed inset-x-4 bottom-24 z-50 flex justify-center md:bottom-6">
          <Toast title="Tema actualizado" duration={8000} onOpenChange={() => setPrevious(null)}
            onUndo={() => change(previous, true)} />
        </div>
      )}
    </div>
  );
}
