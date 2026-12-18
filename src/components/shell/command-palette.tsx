"use client";
import { Command } from "cmdk";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import * as D from "@radix-ui/react-dialog";
import { FolderKanban, LogOut, Moon, Plus, KeyRound } from "lucide-react";
import { MODULES } from "@/lib/modules";

export type PaletteProject = { slug: string; name: string; key: string; color: string };

export function CommandPalette({
  open,
  onOpenChange,
  projects,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  projects: PaletteProject[];
}) {
  const router = useRouter();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === "k" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        onOpenChange(!open);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onOpenChange]);

  const go = (href: string) => {
    onOpenChange(false);
    router.push(href);
  };

  const toggleTheme = () => {
    const dark = document.documentElement.classList.toggle("dark");
    document.cookie = `matrix_theme=${dark ? "dark" : "light"}; path=/; max-age=31536000; samesite=lax`;
    router.refresh();
    onOpenChange(false);
  };

  const logout = async () => {
    onOpenChange(false);
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  };

  const item =
    "flex h-10 transition-colors cursor-pointer items-center gap-2 rounded-md px-2 text-sm text-muted-foreground data-[selected=true]:bg-accent data-[selected=true]:text-foreground [&_svg]:size-4";
  const heading =
    "[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:pb-1 [&_[cmdk-group-heading]]:pt-3 [&_[cmdk-group-heading]]:text-[11px] [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-wide [&_[cmdk-group-heading]]:text-muted-foreground";

  return (
    <D.Root open={open} onOpenChange={onOpenChange}>
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-50 bg-black/50" />
        <D.Content className="fixed left-1/2 top-[15vh] z-50 w-[calc(100%-2rem)] max-w-xl -translate-x-1/2 overflow-hidden rounded-xl border border-border bg-popover shadow-2xl">
          <D.Title className="sr-only">Paleta de comandos</D.Title>
          <D.Description className="sr-only">Busca módulos, proyectos y acciones</D.Description>
          <Command loop>
            <Command.Input
              aria-label="Buscar comandos y proyectos"
              placeholder="Escribe un comando o busca…"
              className="h-12 w-full border-b border-border bg-transparent px-4 text-sm outline-none placeholder:text-muted-foreground"
            />
            <Command.List className="max-h-[60vh] overflow-y-auto p-2">
              <Command.Empty className="py-8 text-center text-sm text-muted-foreground">Sin resultados.</Command.Empty>
              <Command.Group heading="Acciones" className={heading}>
                <Command.Item className={item} onSelect={() => go("/proyectos?nuevo=1")}>
                  <Plus /> Nuevo proyecto
                </Command.Item>
                <Command.Item className={item} onSelect={() => go("/vault?nuevo=1")}>
                  <KeyRound /> Guardar un acceso en el Vault
                </Command.Item>
                <Command.Item className={item} onSelect={toggleTheme}>
                  <Moon /> Cambiar tema claro / oscuro
                </Command.Item>
              </Command.Group>
              {projects.length > 0 && (
                <Command.Group heading="Proyectos" className={heading}>
                  {projects.map((p) => (
                    <Command.Item key={p.slug} value={`proyecto ${p.name} ${p.key}`} className={item} onSelect={() => go(`/proyectos/${p.slug}`)}>
                      <FolderKanban style={{ color: p.color }} /> {p.name}
                      <span className="ml-auto font-mono text-[11px]">{p.key}</span>
                    </Command.Item>
                  ))}
                </Command.Group>
              )}
              <Command.Group heading="Ir a" className={heading}>
                {MODULES.map((m) => (
                  <Command.Item key={m.id} value={`ir ${m.label} ${m.description}`} className={item} onSelect={() => go(m.href)}>
                    <m.icon /> {m.label}
                    <span className="ml-auto text-[11px]">{m.ready ? m.description : "Próximamente"}</span>
                  </Command.Item>
                ))}
              </Command.Group>
              <Command.Group heading="Sesión" className={heading}>
                <Command.Item className={item} onSelect={logout}>
                  <LogOut /> Cerrar sesión
                </Command.Item>
              </Command.Group>
            </Command.List>
          </Command>
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}
