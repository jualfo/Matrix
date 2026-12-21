"use client";
import { useRouter } from "next/navigation";
import { SettingsCommand } from "@/components/arc/blocks/settings-command/settings-command";
import { settingDefinitions, settingsSections, suggestedSettingIds, type SettingValues } from "@/components/arc/blocks/settings-command/settings-command-data";
import { saveSettingsCenter } from "@/lib/actions/settings";

/** Todos los ajustes personales y de empresa en una sola página con búsqueda (⌘K o /). */
export function SettingsCenter({ values, billing }: { values: SettingValues; billing: boolean }) {
  const router = useRouter();
  const sections = billing ? settingsSections : settingsSections.filter((s) => s.id !== "billing");
  const settings = billing ? settingDefinitions : settingDefinitions.filter((d) => d.section !== "billing");
  const suggested = suggestedSettingIds.filter((id) => settings.some((d) => d.id === id));

  async function save(draft: SettingValues, changedIds: string[]) {
    const result = await saveSettingsCenter(draft, changedIds);
    if (!result?.ok) throw new Error(result?.error ?? "No se pudo guardar");
    router.refresh();
  }

  return <SettingsCommand title="Ajustes" sections={sections} settings={settings} defaultValues={values} suggested={suggested} onSave={save} />;
}
