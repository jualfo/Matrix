"use client";
import { SpotifyProvider } from "@/components/music/spotify-provider";
import { NowPlayingDock } from "@/components/music/now-playing-dock";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useRef, useState } from "react";
import { Suspense } from "react";
import * as Tooltip from "@radix-ui/react-tooltip";
import { Notifications } from "./notifications";
import type { NotificationItem } from "@/components/arc/notification-center/notification-center";
import { ChevronLeft, Menu, Search, X } from "lucide-react";
import * as Popover from "@radix-ui/react-popover";
import { accents, type Panel } from "@/lib/panel";
import { MODULES, moduleForPath } from "@/lib/modules";
import { PROJECT_SECTIONS } from "@/lib/project-sections";
import { cn } from "@/lib/utils";
import { Kbd } from "@/components/arc/kbd/kbd";
import { CommandPalette, type PaletteProject } from "./command-palette";
import { UserMenu } from "./user-menu";
import { TerminalProvider, type DockServer } from "@/components/infra/terminal-dock";
import { YtProvider } from "@/components/music/yt-dock";
import { MobileNav, type MobileIa } from "./mobile-nav";
import { OnboardingGate } from "./onboarding-gate";

type Props = {
  /** Spotify conectado: estado compartido y mini reproductor. */
  music?: boolean;
  /** Puede ver la casa: el mini reproductor muestra también lo que suena en Home Assistant. */
  home?: boolean;
  appearance: Panel;
  user: { name: string; email: string; image: string | null; role: string };
  initialExpanded: boolean;
  theme: "dark" | "light";
  servers?: DockServer[];
  terminal?: boolean;
  projects: PaletteProject[];
  alerts?: number;
  notifications: NotificationItem[];
  ia?: MobileIa;
  /** El usuario aún no ha visto la bienvenida. */
  onboarding?: boolean;
  children: React.ReactNode;
};

export function AppShell({ music = false, home = false, appearance, initialExpanded, theme, user, projects, alerts = 0, notifications, servers = [], terminal = false, ia, onboarding = false, children }: Props) {
  const pathname = usePathname();
  const search = useSearchParams();
  const active = moduleForPath(pathname);
  const [expanded, setExpanded] = useState(initialExpanded);
  function toggleRail() {
    document.cookie = `matrix_nav=${expanded ? "icons" : "wide"}; path=/; max-age=31536000; samesite=lax`;
    setExpanded(!expanded);
  }
  const [paletteOpen, setPaletteOpen] = useState(false);

  const projectMatch = pathname.match(/^\/proyectos\/([^/]+)(?:\/([^/]+))?/);
  const project = projectMatch ? projects.find((p) => p.slug === projectMatch[1]) : undefined;

  const groups = ["main", "work", "money", "system"] as const;
  const [mobileOpen, setMobileOpen] = useState(false);

  /** Las secciones de un módulo (y, en Proyectos, los proyectos): van dentro del único menú. */
  const sectionLinks = (m: (typeof MODULES)[number]) => {
    const here = m.id === active.id;
    if (here && m.id === "proyectos" && project)
      return (
        <>
          <Link href="/proyectos" className="mb-1 flex items-center gap-1 px-2 text-xs text-muted-foreground hover:text-foreground">
            <ChevronLeft className="size-3" /> Todos los proyectos
          </Link>
          <p className="mb-1 flex items-center gap-2 px-2 text-xs font-medium">
            <span className="size-2 rounded-full" style={{ background: project.color }} />
            <span className="truncate">{project.name}</span>
          </p>
          {PROJECT_SECTIONS.map((sec) => {
            const href = `/proyectos/${project.slug}${sec.id ? "/" + sec.id : ""}`;
            return (
              <PanelLink key={sec.id || "resumen"} href={href} active={(projectMatch?.[2] ?? "") === sec.id} muted={!sec.ready}>
                {sec.label}
              </PanelLink>
            );
          })}
        </>
      );
    return (
      <>
        {m.sections.map((sec) => {
          const [path, query] = sec.href.split("?");
          const isActive = here && pathname === path && (query ? search.toString() === query : search.toString() === "");
          return (
            <PanelLink key={sec.href} href={sec.href} active={isActive}>
              {sec.label}
            </PanelLink>
          );
        })}
        {m.id === "proyectos" && projects.length > 0 && (
          <>
            <p className="mt-2 px-2 pb-0.5 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">Proyectos</p>
            {projects.slice(0, 12).map((p) => (
              <PanelLink key={p.slug} href={`/proyectos/${p.slug}`} active={false}>
                <span className="size-2 shrink-0 rounded-full" style={{ background: p.color }} />
                <span className="truncate">{p.name}</span>
              </PanelLink>
            ))}
          </>
        )}
      </>
    );
  };
  /** Módulos con secciones que mostrar (los de navegación propia ya la traen en la página). */
  const hasSections = (m: (typeof MODULES)[number]) => !m.ownNav && (m.sections.length > 1 || m.id === "proyectos");

  return (
    <Tooltip.Provider delayDuration={150}>
      <div data-density={appearance.compact ? "compact" : "normal"} data-font={appearance.font} style={{ "--brand": accents[appearance.accent] } as React.CSSProperties} className="matrix-shell flex h-dvh overflow-hidden">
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
              {MODULES.filter((m) => m.group === g && m.id !== "ajustes").map((m) => {
                const here = active.id === m.id;
                const icon = <m.icon className="size-[18px]" />;
                if (!expanded && hasSections(m))
                  return (
                    <RailFlyout key={m.id} href={m.href} label={m.label} active={here} ready={m.ready} links={sectionLinks(m)}>
                      {icon}
                    </RailFlyout>
                  );
                return (
                  <div key={m.id} className={cn("w-full", !expanded && "flex justify-center")}>
                    <RailItem expanded={expanded} href={m.href} label={m.label} active={here} ready={m.ready}>
                      {icon}
                    </RailItem>
                    {/* Un solo menú: las secciones del módulo abierto van debajo de él. */}
                    {expanded && here && hasSections(m) && <div className="mb-1 ml-5 mt-0.5 grid gap-0.5 border-l border-border pl-2">{sectionLinks(m)}</div>}
                  </div>
                );
              })}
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

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="flex h-12 shrink-0 items-center gap-2 border-b border-border px-3 md:px-4">
            <button onClick={() => setMobileOpen(true)} className="rounded p-1.5 text-muted-foreground hover:bg-accent md:hidden" aria-label="Abrir menú">
              <Menu className="size-5" />
            </button>
            <button
              onClick={() => setPaletteOpen(true)}
              className="flex h-8 w-full min-w-0 max-w-md items-center gap-2 rounded-md border border-border bg-muted/40 px-3 text-left text-xs text-muted-foreground hover:bg-muted"
            >
              <Search className="size-3.5" />
              <span className="truncate">Buscar o ejecutar un comando…</span>
              <span className="ml-auto hidden sm:inline-flex"><Kbd keys="mod+k" /></span>
            </button>
            <div className="ml-auto flex shrink-0"><Notifications items={notifications} count={alerts} /></div>
          </header>
          <YtProvider>
            <SpotifyProvider enabled={music}>
              <TerminalProvider servers={servers} enabled={terminal}>
                <main className="h-full overflow-y-auto">
                  {active.ownNav ? children : <div className="mx-auto w-full max-w-6xl px-4 py-5 md:px-6 md:py-6">{children}</div>}
                </main>
              </TerminalProvider>
              <NowPlayingDock home={home} />
            </SpotifyProvider>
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
            <MobileNav projects={projects} ia={ia} />
          </div>
        </div>
      )}
      <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} projects={projects} />
      <Suspense fallback={null}>
        <OnboardingGate pending={onboarding} />
      </Suspense>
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

/** Menú de iconos: al pasar por un módulo, sus secciones salen al lado, sin un segundo panel fijo. */
function RailFlyout({ href, label, active, ready, links, children }: { href: string; label: string; active: boolean; ready: boolean; links: React.ReactNode; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const show = () => {
    if (timer.current) clearTimeout(timer.current);
    setOpen(true);
  };
  const hide = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setOpen(false), 140);
  };
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Anchor asChild>
        <Link
          href={href}
          aria-label={label}
          aria-current={active ? "page" : undefined}
          onPointerEnter={show}
          onPointerLeave={hide}
          onFocus={show}
          onBlur={hide}
          onClick={() => setOpen(false)}
          className={cn(
            "relative flex size-9 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-accent hover:text-foreground [&_svg]:shrink-0",
            active && "bg-accent text-foreground",
            !ready && "opacity-60",
          )}
        >
          {children}
          {active && <span className="absolute -left-2 matrix-nav-marker h-5 w-[3px] rounded-r bg-brand" />}
        </Link>
      </Popover.Anchor>
      <Popover.Portal>
        <Popover.Content
          side="right"
          align="start"
          sideOffset={10}
          onOpenAutoFocus={(e) => e.preventDefault()}
          onPointerEnter={show}
          onPointerLeave={hide}
          onClick={(e) => {
            if ((e.target as HTMLElement).closest("a")) setOpen(false);
          }}
          className="z-50 grid max-h-[70dvh] w-56 gap-0.5 overflow-y-auto rounded-xl border border-border bg-popover p-2 text-popover-foreground shadow-xl"
        >
          <p className="px-2 pb-1 text-xs font-semibold">{label}</p>
          {links}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
