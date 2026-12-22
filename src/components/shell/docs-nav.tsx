"use client";
import { Button } from "@/components/arc/button/button";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactElement } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import * as Tooltip from "@radix-ui/react-tooltip";
import { ArrowRight01Icon, Search01Icon, SidebarLeft01Icon } from "@hugeicons/core-free-icons";
import { Icon } from "@/components/arc/lib/icons";
import { SearchField } from "@/components/arc/search-field/search-field";
import { motionTokensV2 as motionTokens } from "@/components/arc/lib/motion-tokens";
import styles from "@/components/arc/blocks/docs-sidebar/docs-sidebar.module.css";
import type { MatrixModule } from "@/lib/modules";

/** Una página del árbol: una sección del módulo o un proyecto. */
export type NavPage = { key: string; label: string; href: string; active: boolean; dot?: string; muted?: boolean; heading?: string };
export type NavGroup = { module: MatrixModule; here: boolean; pages: NavPage[]; divider?: boolean };

const FULL = 240;
const RAIL = 64;
const fold = { initial: { opacity: 0, height: 0 }, animate: { opacity: 1, height: "auto" }, exit: { opacity: 0, height: 0 } };
const vars = { "--row-hover": "color-mix(in oklab, var(--foreground) 4.5%, transparent)", "--row-active": "color-mix(in oklab, var(--foreground) 7%, transparent)" } as CSSProperties;

function RailTip({ enabled, label, children }: { enabled: boolean; label: string; children: ReactElement }) {
  if (!enabled) return children;
  return (
    <Tooltip.Root>
      <Tooltip.Trigger asChild>{children}</Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Content side="right" sideOffset={10} className="z-50 rounded-md bg-popover px-2 py-1 text-xs text-popover-foreground shadow-lg ring-1 ring-border">
          {label}
        </Tooltip.Content>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
}

function Highlight({ text, q }: { text: string; q: string }) {
  if (!q) return <>{text}</>;
  const i = text.toLowerCase().indexOf(q);
  if (i < 0) return <>{text}</>;
  return (
    <>
      {text.slice(0, i)}
      <mark>{text.slice(i, i + q.length)}</mark>
      {text.slice(i + q.length)}
    </>
  );
}

/**
 * El menú principal con el estilo del Docs sidebar de Arc: módulos como grupos plegables con sus
 * secciones debajo, búsqueda arriba y modo riel (solo iconos) con «[».
 */
export function DocsNav({ groups, rail, onRail, footer }: { groups: NavGroup[]; rail: boolean; onRail: (rail: boolean) => void; footer: React.ReactNode }) {
  const reduce = useReducedMotion();
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<ReadonlySet<string>>(() => new Set(groups.filter((g) => g.here).map((g) => g.module.id)));
  const searchRef = useRef<HTMLInputElement>(null);
  const q = query.trim().toLowerCase();

  // Al cambiar de módulo, su grupo se abre solo.
  const hereId = groups.find((g) => g.here)?.module.id;
  const [prevHere, setPrevHere] = useState(hereId);
  if (hereId !== prevHere) {
    setPrevHere(hereId);
    if (hereId && !open.has(hereId)) setOpen(new Set(open).add(hereId));
  }

  // «[» pliega o despliega el menú (fuera de campos de texto).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "[" || e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as HTMLElement;
      if (t.closest("input, textarea, [contenteditable=true], select")) return;
      e.preventDefault();
      onRail(!rail);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [rail, onRail]);

  const found = useMemo(() => {
    if (!q) return groups;
    return groups
      .map((g) => {
        const self = g.module.label.toLowerCase().includes(q);
        const pages = g.pages.filter((p) => p.label.toLowerCase().includes(q) || p.heading?.toLowerCase().includes(q));
        return self || pages.length ? { ...g, pages: self && !pages.length ? g.pages : pages } : null;
      })
      .filter(Boolean) as NavGroup[];
  }, [groups, q]);

  const firstHref = found[0]?.pages[0]?.href ?? found[0]?.module.href;

  return (
    <motion.div className={styles.sidebar} style={{ ...vars, height: "100%", background: "var(--sidebar, transparent)" }} initial={false} animate={{ width: rail ? RAIL : FULL }} transition={reduce ? { duration: 0 } : motionTokens.spring.smooth} data-rail={rail || undefined}>
      <div className="relative flex h-[52px] shrink-0 items-center px-3">
        <Link href="/" aria-label="Matrix" className={`grid h-8 min-w-8 place-items-center rounded-lg bg-brand/15 px-2 font-mono text-sm font-bold text-brand ${rail ? "mx-auto" : "ml-1"}`}>
          {rail ? "M" : "MATRIX"}
        </Link>
        {!rail && (
          <RailTip enabled label="Solo iconos  [">
            <button type="button" className="absolute right-3 top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground" aria-label="Contraer menú principal" aria-expanded aria-keyshortcuts="[" onClick={() => onRail(true)}>
              <Icon icon={SidebarLeft01Icon} size={18} />
            </button>
          </RailTip>
        )}
      </div>
      <div className={styles.navPanel}>
        <div className={styles.navInner}>
          <div className={styles.searchRow} data-tour="menu">
            <div className={styles.searchClip} data-rail-hidden="" inert={rail}>
              <div className={styles.search}>
                <SearchField
                  ref={searchRef}
                  label="Buscar en el menú"
                  placeholder="Buscar en el menú"
                  value={query}
                  onValueChange={setQuery}
                  autoComplete="off"
                  onKeyDown={(e) => {
                    if (e.key === "Escape" && query) {
                      e.preventDefault();
                      setQuery("");
                    } else if (e.key === "Enter" && firstHref) {
                      e.preventDefault();
                      router.push(firstHref);
                      setQuery("");
                    }
                  }}
                />
              </div>
            </div>
            {rail && (
              <RailTip enabled label="Buscar en el menú">
                <button type="button" className="absolute left-1/2 top-0 grid size-8 -translate-x-1/2 place-items-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground" aria-label="Buscar en el menú" onClick={() => { onRail(false); requestAnimationFrame(() => searchRef.current?.focus()); }}>
                  <Icon icon={Search01Icon} size={18} />
                </button>
              </RailTip>
            )}
          </div>
          <nav className={styles.nav} aria-label="Módulos">
            <div className={styles.tree}>
              {found.map((g) => {
                const M = g.module;
                const expandable = g.pages.length > 0;
                const isOpen = !rail && expandable && (q ? true : open.has(M.id));
                const holds = !isOpen && g.here;
                const lit = rail && g.here;
                const toggle = () =>
                  setOpen((s) => {
                    const n = new Set(s);
                    if (n.has(M.id)) n.delete(M.id);
                    else n.add(M.id);
                    return n;
                  });
                const inner = (
                  <>
                    {(lit || (g.here && !expandable && !rail)) && <span className={styles.groupHighlight} style={{ borderRadius: 8 }} />}
                    <M.icon className={styles.groupIcon} width={16} height={16} />
                    <span className={styles.groupLabel} style={!M.ready ? { opacity: 0.6 } : undefined}>
                      <Highlight text={M.label} q={q} />
                    </span>
                    {holds && expandable && <span className={styles.activeDot} />}
                    {expandable && <Icon icon={ArrowRight01Icon} size={14} className={styles.chevron} />}
                  </>
                );
                return (
                  <div key={M.id} className={styles.group} style={g.divider ? { marginTop: 6, paddingTop: 6, borderTop: "1px solid var(--border)" } : undefined}>
                    <div className={styles.groupInner}>
                      <RailTip enabled={rail} label={M.label}>
                        {expandable && !rail ? (
                          <button type="button" data-tour={`mod-${M.id}`} className={styles.groupButton} data-holds={holds || undefined} data-lit={lit || undefined} aria-expanded={isOpen} onClick={toggle}>
                            {inner}
                          </button>
                        ) : (
                          <Link href={M.href} data-tour={`mod-${M.id}`} className={styles.groupButton} data-holds={g.here || undefined} data-lit={lit || undefined} aria-current={g.here ? "page" : undefined} aria-label={M.label}>
                            {inner}
                          </Link>
                        )}
                      </RailTip>
                      <AnimatePresence initial={false}>
                        {isOpen && (
                          <motion.div key="pages" {...fold} transition={reduce ? { duration: 0 } : motionTokens.spring.smooth} style={{ overflow: "clip" }}>
                            <ul className={styles.pages}>
                              {g.pages.map((p) => (
                                <li key={p.key}>
                                  <Link href={p.href} className={styles.page} aria-current={p.active ? "page" : undefined} style={p.muted ? { opacity: 0.6 } : undefined} onClick={() => setQuery("")}>
                                    {p.active && <span className={styles.pageHighlight} style={{ borderRadius: 8 }} />}
                                    {p.dot && <span className="relative z-[1] size-2 shrink-0 rounded-full" style={{ background: p.dot }} />}
                                    <span className={styles.pageText}>
                                      {p.heading && <span className={styles.pageHeading} style={{ fontSize: 10, textTransform: "uppercase", letterSpacing: ".04em" }}>{p.heading}</span>}
                                      <span className={styles.pageTitle}>
                                        <Highlight text={p.label} q={q} />
                                      </span>
                                    </span>
                                  </Link>
                                </li>
                              ))}
                            </ul>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  </div>
                );
              })}
              {q && found.length === 0 && (
                <div className={styles.empty} data-rail-hidden="" inert={rail}>
                  <div className={styles.emptyBody}>
                    <p>Nada coincide con «{query.trim()}»</p>
                    <Button type="button" variant="secondary" size="sm" onClick={() => setQuery("")}>
                      Borrar búsqueda
                    </Button>
                  </div>
                </div>
              )}
            </div>
          </nav>
          <div className="flex shrink-0 flex-col gap-1 border-t border-border px-3 py-2" data-tour="ajustes">
            {rail && (
              <RailTip enabled label="Mostrar menú  [">
                <button type="button" className="flex h-9 w-9 items-center justify-center rounded-lg text-muted-foreground hover:bg-accent hover:text-foreground" aria-label="Ampliar menú principal" aria-expanded={false} aria-keyshortcuts="[" onClick={() => onRail(false)}>
                  <Icon icon={SidebarLeft01Icon} size={18} className="-scale-x-100" />
                </button>
              </RailTip>
            )}
            {footer}
          </div>
        </div>
      </div>
    </motion.div>
  );
}
