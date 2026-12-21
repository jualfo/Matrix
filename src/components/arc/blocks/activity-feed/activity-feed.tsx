"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Activity, ArrowUp, FolderKanban, KeyRound, ListChecks, LogIn, Settings, ShieldCheck } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { AnimatedCounter } from "../../animated-counter/animated-counter";
import { Avatar } from "../../avatar/avatar";
import { TextMorph } from "../../text-morph/text-morph";
import { motionTokens } from "../../lib/motion-tokens";
import type { ActivityEntry } from "./activity-feed-data";
import styles from "./activity-feed.module.css";

export type { ActivityEntry } from "./activity-feed-data";

export interface ActivityFeedProps {
  /** Events, newest first. */
  items: ActivityEntry[];
  /** Fetches the events after the given id. They wait behind the new updates button until someone shows them. */
  poll?: (after: string) => Promise<ActivityEntry[]>;
  pollInterval?: number;
  className?: string;
}

const icons: Record<string, LucideIcon> = { auth: LogIn, project: FolderKanban, task: ListChecks, vault: KeyRound, settings: Settings, security: ShieldCheck };

function Row({ item, open, onToggle, reduce }: { item: ActivityEntry; open: boolean; onToggle: () => void; reduce: boolean }) {
  const Icon = icons[item.kind] ?? Activity;
  const detailId = `${useId()}-detail`;
  return <motion.li layout={reduce ? false : "position"} className={styles.item} data-id={item.id}
    initial={reduce ? { opacity: 0 } : { opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
    transition={reduce ? { duration: motionTokens.duration.instant } : { layout: motionTokens.spring.smooth, y: motionTokens.spring.smooth, opacity: { duration: motionTokens.duration.standard } }}>
    <span className={styles.avatar}>
      <Avatar name={item.actor} src={item.image ?? undefined} size="sm" className={styles.face} />
      <span className={styles.badge} data-tone={item.failed ? "danger" : undefined} aria-hidden="true"><Icon size={10} strokeWidth={2.25} /></span>
    </span>
    <div className={styles.body}>
      <button type="button" className={styles.head} aria-expanded={open} aria-controls={detailId} onClick={onToggle}>
        <span className={styles.headText}>
          <span className={styles.sentence}><strong>{item.actor}</strong> · {item.text}</span>
          <span className={styles.meta}><span className={styles.metaProject}>{item.area}</span></span>
        </span>
        <span className={styles.side}><span className={styles.time}>{item.time}</span></span>
      </button>
      <AnimatePresence initial={false}>
        {open && <motion.div id={detailId} className={styles.detailWrap} initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }}
          transition={reduce ? { duration: 0 } : { height: motionTokens.spring.smooth, opacity: { duration: motionTokens.duration.standard } }}>
          <div className={styles.detail}><div className={styles.deploy}><dl>
            {item.facts.map(fact => <div key={fact.label}><dt>{fact.label}</dt><dd className={fact.mono ? styles.mono : undefined}>{fact.value}</dd></div>)}
          </dl></div></div>
        </motion.div>}
      </AnimatePresence>
    </div>
  </motion.li>;
}

export function ActivityFeed({ items: initialItems, poll, pollInterval = 30_000, className }: ActivityFeedProps) {
  const reduce = !!useReducedMotion();
  const [added, setAdded] = useState<ActivityEntry[]>([]);
  const [pending, setPending] = useState<ActivityEntry[]>([]);
  const [expanded, setExpanded] = useState<string[]>([]);
  const [status, setStatus] = useState("");
  const root = useRef<HTMLDivElement>(null);

  const items = useMemo(() => {
    const seen = new Set<string>();
    return [...added, ...initialItems].filter(item => !seen.has(item.id) && seen.add(item.id));
  }, [added, initialItems]);
  const groups = useMemo(() => {
    const map = new Map<string, ActivityEntry[]>();
    for (const item of items) map.set(item.day, [...(map.get(item.day) ?? []), item]);
    return [...map.values()];
  }, [items]);

  // New events queue behind the button instead of shoving the list while someone reads it.
  const newest = pending[0]?.id ?? items[0]?.id ?? "0";
  useEffect(() => {
    if (!poll) return;
    let stopped = false;
    const timer = window.setInterval(async () => {
      if (document.hidden) return;
      const fresh = await poll(newest).catch(() => []);
      if (!stopped && fresh.length) setPending(list => [...fresh.filter(item => !list.some(entry => entry.id === item.id)), ...list]);
    }, pollInterval);
    return () => { stopped = true; window.clearInterval(timer); };
  }, [poll, pollInterval, newest]);

  const toggle = (id: string) => setExpanded(list => list.includes(id) ? list.filter(entry => entry !== id) : [...list, id]);

  function showPending() {
    const count = pending.length;
    setAdded(list => [...pending, ...list]);
    setPending([]);
    root.current?.scrollIntoView({ block: "start", behavior: reduce ? "auto" : "smooth" });
    setStatus(count === 1 ? "Se muestra 1 novedad" : `Se muestran ${count} novedades`);
  }

  return <div ref={root} className={`${styles.root} ${className ?? ""}`}>
    <div className={styles.frame}>
      <AnimatePresence initial={false}>
        {pending.length > 0 && <motion.div key="incoming" className={styles.incoming}
          initial={reduce ? { opacity: 0 } : { height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={reduce ? { opacity: 0 } : { height: 0, opacity: 0 }}
          transition={reduce ? { duration: motionTokens.duration.fast } : { height: motionTokens.spring.smooth, opacity: { duration: motionTokens.duration.standard } }}>
          <div className={styles.incomingInner}>
            <button type="button" className={styles.pill} onClick={showPending}>
              <span className={styles.stack} aria-hidden="true">
                <AnimatePresence initial={false}>{pending.slice(0, 3).map(item => <motion.span key={item.id} className={styles.stackItem} layout={!reduce} initial={reduce ? { opacity: 0 } : { opacity: 0, scale: .6 }} animate={{ opacity: 1, scale: 1 }} transition={reduce ? { duration: 0 } : motionTokens.spring.snappy}><Avatar name={item.actor} src={item.image ?? undefined} size="sm" className={styles.stackFace} /></motion.span>)}</AnimatePresence>
              </span>
              <span className={styles.pillText}><span className={styles.inherit}><AnimatedCounter value={pending.length} /></span>&nbsp;<TextMorph>{pending.length === 1 ? "novedad" : "novedades"}</TextMorph></span>
              <ArrowUp size={14} aria-hidden="true" />
            </button>
          </div>
        </motion.div>}
      </AnimatePresence>

      <div className={styles.list}>
        <AnimatePresence initial={false} mode="popLayout">
              {groups.map(entries => { const first = entries[0]!; return <motion.section key={first.day} layout={reduce ? false : "position"} className={styles.group} aria-label={first.dayTitle}
                initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={reduce ? { duration: 0 } : { layout: motionTokens.spring.smooth, opacity: { duration: motionTokens.duration.standard } }}>
                <h3 className={styles.day}><span>{first.dayTitle}</span><span className={styles.dayDate}>{first.dayDate}</span></h3>
                <ol className={styles.items}>
                  <AnimatePresence initial={false} mode="popLayout">
                    {entries.map(item => <Row key={item.id} item={item} open={expanded.includes(item.id)} onToggle={() => toggle(item.id)} reduce={reduce} />)}
                  </AnimatePresence>
                </ol>
              </motion.section>; })}
        </AnimatePresence>
        {!groups.length && <div className={styles.empty}><p>Todavía no hay actividad.</p></div>}
      </div>
    </div>
    <p className={styles.srOnly} role="status" aria-live="polite">{status}</p>
  </div>;
}

export default ActivityFeed;
