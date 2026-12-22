"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type CSSProperties, type ReactNode } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { ArrowRight01Icon, Clock01Icon, LayoutGridIcon, MoreHorizontalIcon, PencilEdit02Icon, Settings01Icon, Tag01Icon, UserMultipleIcon } from "@hugeicons/core-free-icons";
import type { IconSvgElement } from "@hugeicons/react";
import { Icon as Glyph } from "@/components/arc/lib/icons";
import { Button } from "@/components/arc/button/button";
import { AnimatedCounter } from "@/components/arc/animated-counter/animated-counter";
import { motionTokensV2 as motionTokens } from "@/components/arc/lib/motion-tokens";
import styles from "@/components/arc/blocks/inbox-sidebar/inbox-sidebar.module.css";
import { FOLDER_META } from "@/lib/mail/folders";
import type { MailFolder } from "@/lib/mail/types";

export type SidebarItem = { key: string; label: string; href: string; folder?: MailFolder; color?: string; count?: number; strong?: boolean; active: boolean; title?: string; error?: boolean };
export type SidebarSection = { key: string; title: string; icon: "categories" | "labels" | "more" | "accounts"; items: SidebarItem[]; defaultOpen?: boolean; footer?: ReactNode };

const SECTION_ICON: Record<SidebarSection["icon"], IconSvgElement> = { categories: LayoutGridIcon, labels: Tag01Icon, more: MoreHorizontalIcon, accounts: UserMultipleIcon };
const vars = { "--row-hover": "color-mix(in oklab, var(--foreground) 4.5%, transparent)", "--row-active": "color-mix(in oklab, var(--foreground) 7%, transparent)", height: "100%", width: 240, borderRadius: 0 } as CSSProperties;

/**
 * Barra del correo con el Inbox sidebar de Arc: Redactar, carpetas con contadores, y secciones
 * plegables para Categorías (la división por tipo de correo), Etiquetas, Más y Cuentas.
 */
export function InboxSidebar({ folders, sections }: { folders: SidebarItem[]; sections: SidebarSection[] }) {
  const router = useRouter();
  const reduce = useReducedMotion();
  const [open, setOpen] = useState<Record<string, boolean>>(() => Object.fromEntries(sections.map((s) => [s.key, s.defaultOpen ?? s.items.some((i) => i.active)])));
  const smooth = reduce ? { duration: 0 } : motionTokens.spring.smooth;

  const item = (i: SidebarItem) => (
    <li key={i.key}>
      <Link href={i.href} className={styles.navItem} aria-current={i.active ? "page" : undefined} title={i.title}>
        {i.active && <span className={styles.navActive} />}
        <span className={styles.navIcon}>
          {i.folder ? (() => { const F = FOLDER_META[i.folder].icon; return <F width={16} height={16} />; })() : <span className="size-2.5 rotate-45 rounded-[2px]" style={{ background: i.color ?? "var(--text-muted)" }} />}
        </span>
        <span className={styles.navLabel}>{i.label}</span>
        <span className={styles.navTrail}>
          {i.error ? (
            <span className="text-xs text-destructive">!</span>
          ) : (
            !!i.count && (
              <span className={styles.navCount} data-strong={i.strong || undefined}>
                <AnimatedCounter value={i.count} />
              </span>
            )
          )}
        </span>
      </Link>
    </li>
  );

  return (
    <div className="hidden h-full shrink-0 lg:block">
    <motion.div className={styles.sidebar} style={vars}>
      <div className={styles.composeSlot}>
        <Button type="button" className={styles.compose} size="sm" onClick={() => router.push("/correo/redactar")}>
          <span className={styles.composeInner}>
            <Glyph icon={PencilEdit02Icon} size={16} />
            <span className={styles.composeText}>Redactar</span>
          </span>
        </Button>
      </div>
      <nav className={styles.nav} aria-label="Carpetas del correo">
        <ul className={styles.navList}>
          {folders.map(item)}
          <li>
            <Link href="/correo/programados" className={styles.navItem}>
              <span className={styles.navIcon}>
                <Glyph icon={Clock01Icon} size={16} />
              </span>
              <span className={styles.navLabel}>Programados</span>
              <span className={styles.navTrail} />
            </Link>
          </li>
        </ul>
        {sections
          .filter((s) => s.items.length || s.footer)
          .map((s) => {
            const isOpen = !!open[s.key];
            return (
              <div key={s.key} className={styles.section}>
                <span className={styles.sectionRule} aria-hidden="true" />
                <button type="button" className={styles.sectionToggle} aria-expanded={isOpen} data-active={(!isOpen && s.items.some((i) => i.active)) || undefined} onClick={() => setOpen((o) => ({ ...o, [s.key]: !isOpen }))}>
                  <Glyph icon={SECTION_ICON[s.icon]} className={styles.sectionIcon} size={16} />
                  <span className={styles.sectionTitle}>{s.title}</span>
                  <Glyph icon={ArrowRight01Icon} className={styles.chevron} size={14} />
                </button>
                <AnimatePresence initial={false}>
                  {isOpen && (
                    <motion.div key="body" className={styles.sectionBody} initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={smooth}>
                      <ul className={styles.navList}>
                        {s.items.map(item)}
                        {s.footer}
                      </ul>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            );
          })}
      </nav>
      <Link href="/correo/cuentas" className={styles.account}>
        <span className={styles.navIcon}>
          <Glyph icon={Settings01Icon} size={16} />
        </span>
        <span className={styles.accountText}>
          <span>Cuentas de correo</span>
          <span>Conectar y gestionar</span>
        </span>
      </Link>
    </motion.div>
    </div>
  );
}
