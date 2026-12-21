"use client";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useState } from "react";
import { ChevronDown, ChevronLeft, MessageSquarePlus } from "lucide-react";
import { MODULES, moduleForPath, type MatrixModule } from "@/lib/modules";
import { PROJECT_SECTIONS } from "@/lib/project-sections";
import { cn } from "@/lib/utils";
import { ConversationList, type ConvItem } from "@/components/ai/conversation-list";
import type { PaletteProject } from "./command-palette";

export type MobileIa = { items: ConvItem[]; projects: { id: string; name: string; color: string }[] };

const GROUPS: { id: MatrixModule["group"]; label: string }[] = [
  { id: "main", label: "Principal" },
  { id: "work", label: "Trabajo" },
  { id: "money", label: "Dinero" },
  { id: "system", label: "Sistema" },
];

/**
 * Menú del teléfono: cada módulo se despliega y muestra lo mismo que el panel lateral del escritorio
 * (sus secciones, los proyectos, las conversaciones de IA…). El módulo actual viene abierto.
 */
export function MobileNav({ projects, ia }: { projects: PaletteProject[]; ia?: MobileIa }) {
  const pathname = usePathname();
  const search = useSearchParams();
  const active = moduleForPath(pathname);
  const [open, setOpen] = useState<string | null>(active.id);
  const projectMatch = pathname.match(/^\/proyectos\/([^/]+)(?:\/([^/]+))?/);
  const project = projectMatch ? projects.find((p) => p.slug === projectMatch[1]) : undefined;

  const isActive = (href: string) => {
    const [path, query] = href.split("?");
    return pathname === path && (query ? search.toString() === query : search.toString() === "");
  };
  const sub = (href: string, label: React.ReactNode, on: boolean, extra?: string) => (
    <Link key={href} href={href} aria-current={on ? "page" : undefined} className={cn("flex min-h-10 items-center gap-2 rounded-lg px-3 text-[14px] text-muted-foreground active:bg-accent", on && "bg-accent font-medium text-foreground", extra)}>
      {label}
    </Link>
  );

  return (
    <nav className="grid gap-4 p-3" aria-label="Menú">
      {GROUPS.map((g) => {
        const mods = MODULES.filter((m) => m.group === g.id);
        if (!mods.length) return null;
        return (
          <div key={g.id} className="grid gap-0.5">
            <p className="px-3 pb-1 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{g.label}</p>
            {mods.map((m) => {
              const expanded = open === m.id;
              const here = active.id === m.id;
              // Ajustes y Correo traen su propia navegación dentro de la página: aquí son un enlace, sin repetirla.
              // IA sí se despliega: en el teléfono sus conversaciones solo están en este menú.
              const hasMore = m.id === "proyectos" || m.id === "ia" || (m.sections.length > 1 && !m.ownNav);
              return (
                <div key={m.id} className={cn("rounded-xl", expanded && hasMore && "bg-muted/40")}>
                  <div className="flex items-center">
                    {hasMore ? (
                      <button
                        onClick={() => setOpen(expanded ? null : m.id)}
                        aria-expanded={expanded}
                        className={cn("flex min-h-11 flex-1 items-center gap-3 rounded-xl px-3 text-[15px]", here ? "font-medium text-foreground" : "text-foreground/85", !m.ready && "opacity-50")}
                      >
                        <m.icon className={cn("size-5 shrink-0", here ? "text-brand" : "text-muted-foreground")} />
                        <span className="flex-1 text-left">{m.label}</span>
                        <ChevronDown className={cn("size-4 text-muted-foreground transition-transform", expanded && "rotate-180")} />
                      </button>
                    ) : (
                      <Link href={m.href} className={cn("flex min-h-11 flex-1 items-center gap-3 rounded-xl px-3 text-[15px]", here ? "bg-accent font-medium text-foreground" : "text-foreground/85", !m.ready && "opacity-50")}>
                        <m.icon className={cn("size-5 shrink-0", here ? "text-brand" : "text-muted-foreground")} />
                        <span className="flex-1">{m.label}</span>
                      </Link>
                    )}
                  </div>
                  {expanded && hasMore && (
                    <div className="grid gap-0.5 pb-2 pl-8 pr-1">
                      {/* Dentro de un proyecto: sus secciones primero */}
                      {m.id === "proyectos" && project && (
                        <>
                          {sub("/proyectos", <><ChevronLeft className="size-3.5" /> Todos los proyectos</>, false, "text-xs")}
                          <p className="flex items-center gap-2 px-3 pt-1 text-xs font-medium">
                            <span className="size-2 rounded-full" style={{ background: project.color }} />
                            {project.name}
                          </p>
                          {PROJECT_SECTIONS.map((s) => sub(`/proyectos/${project.slug}${s.id ? "/" + s.id : ""}`, s.label, (projectMatch?.[2] ?? "") === s.id))}
                          <div className="my-1 h-px bg-border" />
                        </>
                      )}
                      {m.id === "ia" && sub("/ia", <><MessageSquarePlus className="size-4 text-brand" /> Nueva conversación</>, pathname === "/ia")}
                      {m.sections.filter((s) => !(m.id === "ia" && s.href === "/ia")).map((s) => sub(s.href, s.label, isActive(s.href)))}
                      {m.id === "proyectos" && projects.length > 0 && (
                        <>
                          <p className="px-3 pb-0.5 pt-2 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">Proyectos</p>
                          {projects.slice(0, 15).map((p) =>
                            sub(
                              `/proyectos/${p.slug}`,
                              <>
                                <span className="size-2 shrink-0 rounded-full" style={{ background: p.color }} />
                                <span className="truncate">{p.name}</span>
                              </>,
                              project?.slug === p.slug && !projectMatch?.[2],
                            ),
                          )}
                        </>
                      )}
                      {m.id === "ia" && ia && (
                        <div className="mt-1 flex max-h-[50dvh] flex-col border-t border-border pt-1">
                          <ConversationList items={ia.items} projects={ia.projects} currentId={pathname.match(/^\/ia\/([a-z0-9]{20,})/)?.[1]} />
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        );
      })}
    </nav>
  );
}
