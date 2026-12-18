"use client";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useState } from "react";
import * as Tooltip from "@radix-ui/react-tooltip";
import { Bell, ChevronLeft, Menu, PanelLeft, Search, X } from "lucide-react";
import { MODULES, moduleForPath } from "@/lib/modules";
import { PROJECT_SECTIONS } from "@/lib/project-sections";
import { cn } from "@/lib/utils";
import { Kbd } from "@/components/arc/kbd/kbd";
import { CommandPalette, type PaletteProject } from "./command-palette";
import { UserMenu } from "./user-menu";
import { TerminalProvider, type DockServer } from "@/components/infra/terminal-dock";
import { YtProvider } from "@/components/music/yt-dock";

type Props = {
  user: { name: string; email: string; image: string | null; role: string };
  initialExpanded: boolean;
  theme: "dark" | "light";
  servers?: DockServer[];
  terminal?: boolean;
  projects: PaletteProject[];
  alerts?: number;
  children: React.ReactNode;
};

export function AppShell({ initialExpanded, theme, user, projects, alerts = 0, servers = [], terminal = false, children }: Props) {
  const pathname = usePathname();
  const search = useSearchParams();
  const active = moduleForPath(pathname);
  const [expanded, setExpanded] = useState(initialExpanded);
  function toggleRail() {
    document.cookie = `matrix_nav=${expanded ? "icons" : "wide"}; path=/; max-age=31536000; samesite=lax`;
    setExpanded(!expanded);
  }
  const [panelOpen, setPanelOpen] = useState(true);
  const [paletteOpen, setPaletteOpen] = useState(false);

  const projectMatch = pathname.match(/^\/proyectos\/([^/]+)(?:\/([^/]+))?/);
  const project = projectMatch ? projects.find((p) => p.slug === projectMatch[1]) : undefined;

  const groups = ["main", "work", "money", "system"] as const;
  const [mobileOpen, setMobileOpen] = useState(false);

  const panelNav = (
            <nav className="flex flex-1 flex-col gap-0.5 overflow-y-auto px-2 pb-3">
              {project ? (
                <>
                  <Link href="/proyectos" className="mb-2 flex items-center gap-1 px-2 text-xs text-muted-foreground hover:text-foreground">
                    <ChevronLeft className="size-3" /> Todos los proyectos
                  </Link>
                  <div className="mb-2 flex items-center gap-2 px-2">
                    <span className="size-2.5 rounded-full" style={{ background: project.color }} />
                    <span className="font-mono text-xs text-muted-foreground">{project.key}</span>
                  </div>
                  {PROJECT_SECTIONS.map((s) => {
                    const href = `/proyectos/${project.slug}${s.id ? "/" + s.id : ""}`;
                    const isActive = (projectMatch?.[2] ?? "") === s.id;
                    return (
                      <PanelLink key={s.id || "resumen"} href={href} active={isActive} muted={!s.ready}>
                        {s.label}
                      </PanelLink>
                    );
                  })}
                </>
              ) : (
                <>
                  {active.sections.map((s) => {
                    const [path, query] = s.href.split("?");
                    const current = search.toString();
                    const isActive = pathname === path && (query ? current === query : current === "");
                    return (
                      <PanelLink key={s.href} href={s.href} active={isActive}>
                        {s.label}
                      </PanelLink>
                    );
                  })}
                  {active.id === "proyectos" && projects.length > 0 && (
                    <>
                      <p className="mt-4 px-2 pb-1 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">Proyectos</p>
                      {projects.slice(0, 12).map((p) => (
                        <PanelLink key={p.slug} href={`/proyectos/${p.slug}`} active={false}>
                          <span className="size-2 rounded-full" style={{ background: p.color }} />
                          <span className="truncate">{p.name}</span>
                        </PanelLink>
                      ))}
                    </>
                  )}
                </>
              )}
            </nav>
  );

  return (
    <Tooltip.Provider delayDuration={150}>
      <div className="matrix-shell flex h-dvh overflow-hidden">
        {/* Nivel 1: riel de módulos */}
        <nav className={cn("hidden shrink-0 flex-col items-center border-r bg-sidebar py-2 md:flex motion-safe:transition-[width] duration-200", expanded ? "w-52" : "w-14")} aria-label="Módulos">
          <div className={cn("flex w-full shrink-0 items-center gap-1 pb-2", expanded ? "justify-between px-3" : "flex-col")}>
            <Link href="/" aria-label="Matrix" className="grid h-9 min-w-9 place-items-center rounded-lg bg-brand/15 px-2 font-mono text-sm font-bold text-brand">
              {expanded ? "MATRIX" : "M"}
            </Link>
            <button type="button" aria-expanded={expanded} onClick={toggleRail}
              aria-label={expanded ? "Contraer menú principal" : "Ampliar menú principal"}
              title={expanded ? "Solo iconos" : "Mostrar nombres"}
              className="grid size-9 place-items-center rounded-lg text-muted-foreground hover:bg-accent hover:text-foreground">
              <ChevronLeft className={cn("size-4 transition-transform", !expanded && "rotate-180")} />
            </button>
          </div>
          <div className="min-h-0 w-full flex-1 overflow-y-auto overflow-x-hidden [scrollbar-width:thin]">
          {groups.map((g, gi) => (
            <div key={g} className="flex flex-col items-center gap-1 px-2">
              {gi > 0 && <div className={cn("my-1 h-px bg-border", expanded ? "w-full" : "w-6")} />}
              {MODULES.filter((m) => m.group === g && m.id !== "ajustes").map((m) => (
                <RailItem expanded={expanded} key={m.id} href={m.href} label={m.label} active={active.id === m.id} ready={m.ready}>
                  <m.icon className="size-[18px]" />
                </RailItem>
              ))}
            </div>
          ))}
          </div>
          <div className="flex w-full shrink-0 flex-col items-center gap-1 border-t px-2 pt-2">
            {(() => {
              const s = MODULES.find((m) => m.id === "ajustes")!;
              return (
                <RailItem expanded={expanded} href={s.href} label={s.label} active={active.id === "ajustes"} ready>
                  <s.icon className="size-[18px]" />
                </RailItem>
              );
            })()}
            <UserMenu user={user} theme={theme} expanded={expanded} />
          </div>
        </nav>

        {/* Nivel 2: panel contextual del módulo */}
        {panelOpen && !active.ownNav && (
          <aside className={cn("hidden w-60 shrink-0 flex-col border-r border-border bg-sidebar/60", expanded ? "xl:flex" : "md:flex")}>
            <div className="flex h-12 items-center justify-between px-3">
              <span className="text-sm font-semibold">{project ? project.name : active.label}</span>
              <button
                onClick={() => setPanelOpen(false)}
                className="rounded p-1 text-muted-foreground hover:bg-accent"
                aria-label="Ocultar panel"
              >
                <PanelLeft className="size-4" />
              </button>
            </div>
            {panelNav}
          </aside>
        )}

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="flex h-12 shrink-0 items-center gap-2 border-b border-border px-3 md:px-4">
            <button onClick={() => setMobileOpen(true)} className="rounded p-1.5 text-muted-foreground hover:bg-accent md:hidden" aria-label="Abrir menú">
              <Menu className="size-5" />
            </button>
            {(!panelOpen || expanded) && !active.ownNav && (
              <button onClick={() => {
                if (expanded && window.innerWidth < 1280) toggleRail();
                setPanelOpen(true);
              }} className={cn("hidden rounded p-1 text-muted-foreground hover:bg-accent md:block", panelOpen && "xl:hidden")} aria-label="Mostrar panel">
                <PanelLeft className="size-4" />
              </button>
            )}
            <button
              onClick={() => setPaletteOpen(true)}
              className="flex h-8 w-full min-w-0 max-w-md items-center gap-2 rounded-md border border-border bg-muted/40 px-3 text-left text-xs text-muted-foreground hover:bg-muted"
            >
              <Search className="size-3.5" />
              <span className="truncate">Buscar o ejecutar un comando…</span>
              <span className="ml-auto hidden sm:inline-flex"><Kbd keys="mod+k" /></span>
            </button>
            <Link href="/infra/alertas" className="relative ml-auto rounded-md p-1.5 text-muted-foreground hover:bg-accent" aria-label={`${alerts} alertas sin leer`}>
              <Bell className="size-4" />
              {alerts > 0 && (
                <span className="absolute -right-0.5 -top-0.5 grid min-w-4 place-items-center rounded-full bg-destructive px-1 text-[10px] font-medium text-white">
                  {alerts > 99 ? "99+" : alerts}
                </span>
              )}
            </Link>
          </header>
          <YtProvider>
            <TerminalProvider servers={servers} enabled={terminal}>
              <main className="h-full overflow-y-auto">
                {active.ownNav ? children : <div className="mx-auto w-full max-w-6xl px-4 py-5 md:px-6 md:py-6">{children}</div>}
              </main>
            </TerminalProvider>
          </YtProvider>
        </div>
      </div>
      {mobileOpen && (
        <div className="fixed inset-0 z-50 md:hidden" role="dialog" aria-modal="true" aria-label="Menú">
          <button className="absolute inset-0 bg-black/60" aria-label="Cerrar menú" onClick={() => setMobileOpen(false)} />
          <div
            className="absolute inset-y-0 left-0 flex w-[85%] max-w-sm flex-col overflow-y-auto border-r border-border bg-background pb-[max(1.5rem,env(safe-area-inset-bottom))]"
            onClick={(e) => {
              if ((e.target as HTMLElement).closest("a")) setMobileOpen(false);
            }}
          >
            <div className="sticky top-0 z-10 flex min-h-12 items-center justify-between border-b border-border bg-background px-4 pt-[env(safe-area-inset-top)]">
              <Link href="/" className="font-mono text-sm font-bold text-brand">
                MATRIX
              </Link>
              <button onClick={() => setMobileOpen(false)} className="rounded p-1.5 text-muted-foreground" aria-label="Cerrar menú">
                <X className="size-5" />
              </button>
            </div>
            <div className="flex items-center gap-2 border-b border-border px-4 py-2 text-xs text-muted-foreground">
              <UserMenu user={user} theme={theme} onNavigate={() => setMobileOpen(false)} /> <span className="truncate">{user.name}</span>
            </div>
            <div className="grid grid-cols-3 gap-1 p-3 sm:grid-cols-4">
              {MODULES.map((m) => (
                <Link
                  key={m.id}
                  href={m.href}
                  className={cn("flex flex-col items-center gap-1 rounded-lg p-2 text-center text-[11px] text-muted-foreground", active.id === m.id && "bg-accent text-foreground", !m.ready && "opacity-50")}
                >
                  <m.icon className="size-5" />
                  <span className="wrap-anywhere">{m.label}</span>
                </Link>
              ))}
            </div>
            {(!active.ownNav || active.sections.length > 0) && (
              <div className="border-t border-border pt-3">
                <p className="px-4 pb-2 text-xs font-semibold">{project ? project.name : active.label}</p>
                {panelNav}
              </div>
            )}

          </div>
        </div>
      )}
      <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} projects={projects} />
    </Tooltip.Provider>
  );
}

function RailItem({
  expanded,
  href,
  label,
  active,
  ready,
  children,
}: {
  href: string;
  label: string;
  active: boolean;
  expanded: boolean;
  ready: boolean;
  children: React.ReactNode;
}) {
  return (
    <Tooltip.Root open={expanded ? false : undefined}>
      <Tooltip.Trigger asChild>
        <Link
          href={href}
          aria-label={label}
          aria-current={active ? "page" : undefined}
          className={cn(
            "relative flex h-9 shrink-0 items-center rounded-lg text-muted-foreground transition-colors hover:bg-accent hover:text-foreground [&_svg]:shrink-0",
            expanded ? "w-full gap-3 px-2.5 text-[13px]" : "w-9 justify-center",
            active && "bg-accent text-foreground",
            !ready && "opacity-60",
          )}
        >
          {children}
          {expanded && <span className="truncate">{label}</span>}
          {active && <span className="absolute -left-2 matrix-nav-marker h-5 w-[3px] rounded-r bg-brand" />}
        </Link>
      </Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Content side="right" sideOffset={8} className="z-50 rounded-md bg-popover px-2 py-1 text-xs text-popover-foreground shadow-lg ring-1 ring-border">
          {label}
          {!ready && <span className="ml-1 text-muted-foreground">· pronto</span>}
        </Tooltip.Content>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
}

function PanelLink({
  href,
  active,
  muted,
  children,
}: {
  href: string;
  active: boolean;
  muted?: boolean;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      className={cn(
        "flex h-8 items-center gap-2 rounded-md px-2 text-[13px] text-muted-foreground transition-colors hover:bg-accent hover:text-foreground",
        active && "bg-accent font-medium text-foreground",
        muted && "opacity-60",
      )}
    >
      {children}
    </Link>
  );
}
