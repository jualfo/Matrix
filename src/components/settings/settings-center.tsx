"use client";
import type { ReactNode } from "react";
import { useRouter } from "next/navigation";
import { SettingsCommand } from "@/components/arc/blocks/settings-command/settings-command";
import { settingDefinitions, settingsSections, suggestedSettingIds, type SettingValues } from "@/components/arc/blocks/settings-command/settings-command-data";
import { saveSettingsCenter } from "@/lib/actions/settings";

/** Todos los ajustes personales y de empresa en una sola página con búsqueda (⌘K o /). */
export function SettingsCenter({ values, billing, notifications, controls, initialSection }: { values: SettingValues; billing: boolean; notifications: boolean; controls: Record<string, ReactNode>; initialSection?: string }) {
  const router = useRouter();
  const hidden = new Set([...(billing ? [] : ["billing"]), ...(notifications ? [] : ["notifications"])]);
  const sections = settingsSections.filter((s) => !hidden.has(s.id));
  const settings = settingDefinitions.filter((d) => !hidden.has(d.section));
  const suggested = suggestedSettingIds.filter((id) => settings.some((d) => d.id === id));

  async function save(draft: SettingValues, changedIds: string[]) {
    const result = await saveSettingsCenter(draft, changedIds);
    if (!result?.ok) throw new Error(result?.error ?? "No se pudo guardar");
    // La clase del <html> no cambia con router.refresh(): se aplica aquí para que el tema se vea al momento.
    if (changedIds.includes("theme")) document.documentElement.classList.toggle("dark", draft.theme !== "light");
    router.refresh();
  }

  return <SettingsCommand title="Ajustes" sections={sections} settings={settings} defaultValues={values} suggested={suggested} onSave={save} controls={controls} initialSection={initialSection} />;
}
