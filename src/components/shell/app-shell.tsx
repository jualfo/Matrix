"use client";
import { SpotifyProvider } from "@/components/music/spotify-provider";
import { NowPlayingDock } from "@/components/music/now-playing-dock";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useState } from "react";
import { Suspense } from "react";
import * as Tooltip from "@radix-ui/react-tooltip";
import { Notifications } from "./notifications";
import type { NotificationItem } from "@/components/arc/notification-center/notification-center";
import { ArrowLeft, Menu, Search, X } from "lucide-react";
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
import { MatrixTour } from "./matrix-tour";
import { QuickAsk } from "@/components/ai/quick-ask";
import { DocsNav, type NavGroup, type NavPage } from "./docs-nav";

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
  /** Áreas con menú propio (correo, IA, calendario, estudio de facturas): su menú sustituye al principal y arriba queda «Menú» para volver. */
  const areaNav = /^\/(correo|ia|calendario)(\/|$)|^\/facturacion\/estudio(\/|$)/.test(pathname);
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

  /** Módulos con secciones que mostrar (los de navegación propia ya la traen en la página). */
  const hasSections = (m: (typeof MODULES)[number]) => !m.ownNav && (m.sections.length > 1 || m.id === "proyectos");

  const navGroups: NavGroup[] = groups.flatMap((g, gi) =>
    MODULES.filter((m) => m.group === g && m.id !== "ajustes").map((m, i) => {
      const here = m.id === active.id;
      let pages: NavPage[] = [];
      if (hasSections(m)) {
        if (m.id === "proyectos" && here && project)
          pages = [
            { key: "__all", label: "← Todos los proyectos", href: "/proyectos", active: false },
            ...PROJECT_SECTIONS.map((sec, si) => ({
              key: sec.id || "resumen",
              label: sec.label,
              href: `/proyectos/${project.slug}${sec.id ? "/" + sec.id : ""}`,
              active: (projectMatch?.[2] ?? "") === sec.id,
              muted: !sec.ready,
              heading: si === 0 ? project.name : undefined,
              dot: si === 0 ? project.color : undefined,
            })),
          ];
        else {
          pages = m.sections.map((sec) => {
            const [path, query] = sec.href.split("?");
            return { key: sec.href, label: sec.label, href: sec.href, active: here && pathname === path && (query ? search.toString() === query : search.toString() === "") };
          });
          if (m.id === "proyectos")
            pages.push(...projects.slice(0, 12).map((pr, pi) => ({ key: pr.slug, label: pr.name, href: `/proyectos/${pr.slug}`, active: false, dot: pr.color, heading: pi === 0 ? "Proyectos" : undefined })));
        }
      }
      return { module: m, here, pages, divider: gi > 0 && i === 0 };
    }),
  );

  return (
    <Tooltip.Provider delayDuration={150}>
      <div data-density={appearance.compact ? "compact" : "normal"} data-font={appearance.font} style={{ "--brand": accents[appearance.accent] } as React.CSSProperties} className="matrix-shell flex h-dvh overflow-hidden">
        {/* Menú principal (Docs sidebar de Arc): módulos plegables con sus secciones. */}
        <div className={cn("hidden h-full shrink-0", !areaNav && "md:block")}>
          <DocsNav
            rail={!expanded}
            onRail={(rail) => {
              if (rail === !expanded) return;
              toggleRail();
            }}
            groups={navGroups}
            footer={
              <>
                {(() => {
                  const s = MODULES.find((m) => m.id === "ajustes")!;
                  return (
                    <RailItem expanded={expanded} href={s.href} label={s.label} active={active.id === "ajustes"} ready>
                      <s.icon className="size-[18px]" />
                    </RailItem>
                  );
                })()}
                <UserMenu user={user} theme={theme} expanded={expanded} />
              </>
            }
          />
        </div>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="flex h-12 shrink-0 items-center gap-2 border-b border-border px-3 md:px-4">
            <button onClick={() => setMobileOpen(true)} className="rounded p-1.5 text-muted-foreground hover:bg-accent md:hidden" aria-label="Abrir menú">
              <Menu className="size-5" />
            </button>
            {areaNav && (
              <button
                onClick={() => setMobileOpen(true)}
                className="hidden h-8 shrink-0 items-center gap-1.5 rounded-md border border-border px-2.5 text-xs font-medium text-muted-foreground hover:bg-accent hover:text-foreground md:inline-flex"
                aria-label="Volver al menú principal"
                title="Volver al menú principal"
              >
                <ArrowLeft className="size-3.5" />
                Menú
                <span className="text-muted-foreground/60">·</span>
                <span className="text-foreground">{active.label}</span>
              </button>
            )}
            <button
              data-tour="buscar"
              onClick={() => setPaletteOpen(true)}
              className="flex h-8 w-full min-w-0 max-w-md items-center gap-2 rounded-md border border-border bg-muted/40 px-3 text-left text-xs text-muted-foreground hover:bg-muted"
            >
              <Search className="size-3.5" />
              <span className="truncate">Buscar o ejecutar un comando…</span>
              <span className="ml-auto hidden sm:inline-flex"><Kbd keys="mod+k" /></span>
            </button>
            <div className="ml-auto flex shrink-0" data-tour="avisos"><Notifications items={notifications} count={alerts} /></div>
          </header>
          <YtProvider>
            <SpotifyProvider enabled={music}>
              <TerminalProvider servers={servers} enabled={terminal}>
                <main className="h-full overflow-y-auto">
                  {active.ownNav || pathname === "/facturacion/estudio" ? children : <div className="mx-auto w-full max-w-6xl px-4 py-5 md:px-6 md:py-6">{children}</div>}
                </main>
              </TerminalProvider>
              <NowPlayingDock home={home} />
              <QuickAsk />
            </SpotifyProvider>
          </YtProvider>
        </div>
      </div>
      {mobileOpen && (
        <div className={cn("fixed inset-0 z-50", !areaNav && "md:hidden")} role="dialog" aria-modal="true" aria-label="Menú">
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
        <MatrixTour pending={onboarding} />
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
