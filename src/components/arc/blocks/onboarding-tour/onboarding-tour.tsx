"use client";

import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import type { KeyboardEvent as ReactKeyboardEvent } from "react";
import Image from "next/image";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { ArrowRight, Bell, Check, ChevronUp, FolderKanban, Home, Inbox, LineChart, Minus, Plus, Search, Settings, UserPlus, X } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Button } from "../../button/button";
import { motionTokens } from "../../lib/motion-tokens";
import { person } from "../../lib/media";
import type { PersonId } from "../../lib/media";
import { invitee, sampleProjects, teamSample, tourSteps } from "./onboarding-tour-data";
import type { SampleProject, TourStep } from "./onboarding-tour-data";
import styles from "./onboarding-tour.module.css";

/** Sample images load from uiarc.dev as they are. Your own go through next/image's optimizer. */
const fromArc = (src: unknown) => String((src as { src?: string } | undefined)?.src ?? src).startsWith("https://uiarc.dev/");

export type { TourStep } from "./onboarding-tour-data";

export interface OnboardingTourProps {
  /** Checklist steps in order. Steps with a target also appear in the tour. */
  steps?: TourStep[];
  /** Ids finished before the tour loads, on top of steps marked done. */
  defaultCompleted?: string[];
  /** Called with the finished ids whenever a step completes. */
  onProgress?: (completed: string[]) => void;
  /** Called when someone skips the tour, with the step they left on so you can offer to resume later. */
  onSkip?: (stepId: string) => void;
  className?: string;
}

type Mode = "card" | "tip" | "mini";
type Box = { x: number; y: number; width: number; height: number };
type Placement = { shell: Box; spot: Box | null };

const enterEase = [...motionTokens.ease.enter] as [number, number, number, number];
const fly = motionTokens.spring.morph;
const PAD = 6;
const navItems: { label: string; icon: LucideIcon }[] = [{ label: "Home", icon: Home }, { label: "Projects", icon: FolderKanban }, { label: "Inbox", icon: Inbox }, { label: "Reports", icon: LineChart }, { label: "Settings", icon: Settings }];

function Ring({ value, size }: { value: number; size: number }) {
  const reduce = useReducedMotion();
  const r = (size - 4) / 2;
  return <svg className={styles.ring} width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
    <circle cx={size / 2} cy={size / 2} r={r} className={styles.ringTrack} />
    <motion.circle cx={size / 2} cy={size / 2} r={r} className={styles.ringValue} initial={false} animate={{ pathLength: Math.max(.001, value) }} transition={reduce ? { duration: 0 } : { ...motionTokens.spring.smooth, visualDuration: .7 }} style={{ rotate: -90, transformOrigin: "50% 50%" }} />
  </svg>;
}

function ProjectCard({ project, fresh }: { project: SampleProject; fresh?: boolean }) {
  const reduce = useReducedMotion();
  return <motion.li className={styles.project} layout={!reduce} initial={fresh && !reduce ? { opacity: 0, scale: .96, filter: "blur(4px)" } : false} animate={{ opacity: 1, scale: 1, filter: "blur(0px)" }} transition={reduce ? { duration: 0 } : motionTokens.spring.smooth}>
    <span className={styles.projectName}>{project.name}</span>
    <span className={styles.projectMeta}><span className={styles.status} data-tone={project.tone}>{project.status}</span><span>Due {project.due}</span></span>
    <span className={styles.faces}>{project.people.map(id => { const item = person(id); return <Image key={id} src={item.src} unoptimized={fromArc(item.src)} alt={item.name} width={20} height={20} />; })}</span>
  </motion.li>;
}

export function OnboardingTour({ steps = tourSteps, defaultCompleted = [], onProgress, onSkip, className }: OnboardingTourProps) {
  const reduce = !!useReducedMotion();
  const uid = useId();
  const [completed, setCompleted] = useState<string[]>(() => [...new Set([...steps.filter(step => step.done).map(step => step.id), ...defaultCompleted])]);
  const [mode, setMode] = useState<Mode>("card");
  const [current, setCurrent] = useState<string | null>(null);
  const [resumeAt, setResumeAt] = useState<string | null>(null);
  const [stage, setStage] = useState({ width: 0, height: 0 });
  const [size, setSize] = useState({ width: 300, height: 260 });
  // The shell takes its first measured size in place; only later changes travel on the spring.
  const [settled, setSettled] = useState(false);
  const [projects, setProjects] = useState<SampleProject[]>(sampleProjects);
  const [team, setTeam] = useState<PersonId[]>(teamSample);
  const [nav, setNav] = useState("Projects");
  const [status, setStatus] = useState("");
  const stageRef = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement | null>(null);
  const primary = useRef<HTMLButtonElement>(null);
  const timers = useRef(new Set<number>());

  const tourIds = steps.filter(step => step.target).map(step => step.id);
  const step = steps.find(item => item.id === current) ?? null;
  const progress = completed.length / Math.max(1, steps.length);
  const allDone = steps.every(item => completed.includes(item.id));
  const is = (id: string) => completed.includes(id);

  const later = useCallback((run: () => void, ms: number) => {
    const timer = window.setTimeout(() => { timers.current.delete(timer); run(); }, ms);
    timers.current.add(timer);
  }, []);
  useEffect(() => { const pending = timers.current; return () => pending.forEach(timer => window.clearTimeout(timer)); }, []);

  useLayoutEffect(() => {
    const node = stageRef.current;
    if (!node) return;
    const measure = () => setStage({ width: node.offsetWidth, height: node.offsetHeight });
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  // The shell's size follows whatever it holds; the content is laid out at its final width so nothing reflows mid-flight.
  const measureContent = useCallback((node: HTMLDivElement | null) => {
    // Only the entering copy reports in; the leaving copy unmounting must not clear it.
    if (!node) return;
    content.current = node;
    setSize({ width: node.offsetWidth, height: node.offsetHeight });
  }, []);
  useEffect(() => {
    if (settled || !stage.width || !content.current) return;
    const frame = requestAnimationFrame(() => setSettled(true));
    return () => cancelAnimationFrame(frame);
  }, [settled, stage.width, size]);
  useEffect(() => {
    const node = content.current;
    if (!node || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => setSize({ width: node.offsetWidth, height: node.offsetHeight }));
    observer.observe(node);
    return () => observer.disconnect();
  }, [mode, current]);

  // Corner modes need no measuring; the tooltip reads its target's box a frame later, once layout has settled.
  const [tipPlacement, setTipPlacement] = useState<Placement | null>(null);
  const inset = 12;
  const corner: Placement | null = stage.width ? { shell: { x: stage.width - size.width - inset, y: stage.height - size.height - inset, width: size.width, height: size.height }, spot: null } : null;
  const placement = mode === "tip" && step?.target && tipPlacement ? tipPlacement : corner;
  useLayoutEffect(() => {
    if (mode !== "tip" || !step?.target) return;
    const frame = requestAnimationFrame(() => {
      const root = stageRef.current;
      const target = root?.querySelector<HTMLElement>(`[data-tour="${step.target}"]`);
      if (!root || !target) return;
      const a = target.getBoundingClientRect(), b = root.getBoundingClientRect();
      const spot = { x: a.left - b.left - PAD, y: a.top - b.top - PAD, width: a.width + PAD * 2, height: a.height + PAD * 2 };
      const gap = 14;
      const below = spot.y + spot.height + gap + size.height <= stage.height - 8 || spot.y - gap - size.height < 8;
      const y = below ? spot.y + spot.height + gap : spot.y - gap - size.height;
      const x = Math.max(8, Math.min(stage.width - size.width - 8, spot.x + spot.width / 2 - size.width / 2));
      setTipPlacement({ shell: { x, y, width: size.width, height: size.height }, spot });
    });
    return () => cancelAnimationFrame(frame);
  }, [mode, size.height, size.width, stage.height, stage.width, step?.target, completed, projects.length, team.length]);

  function complete(id: string) {
    if (completed.includes(id)) return;
    const next = [...completed, id];
    setCompleted(next);
    onProgress?.(next);
    const done = steps.find(item => item.id === id);
    setStatus(`${done?.title ?? "Step"} done. ${next.length} of ${steps.length} complete.`);
    if (mode === "tip" && current === id) later(() => advance(1, next), reduce ? 200 : 650);
  }

  function nextOpen(from: string | null, direction: 1 | -1, done = completed) {
    const order = direction === 1 ? tourIds : [...tourIds].reverse();
    const start = from ? order.indexOf(from) + 1 : 0;
    return order.slice(start).find(id => !done.includes(id)) ?? null;
  }

  function start(at?: string) {
    const first = at ?? resumeAt ?? nextOpen(null, 1) ?? tourIds[0];
    if (!first) return;
    setCurrent(first);
    setResumeAt(null);
    setMode("tip");
    setStatus(`Tour started. ${steps.find(item => item.id === first)?.title}.`);
    later(() => primary.current?.focus({ preventScroll: true }), reduce ? 0 : 420);
  }

  function advance(direction: 1 | -1, done = completed) {
    const index = current ? tourIds.indexOf(current) : -1;
    const next = direction === 1 ? (nextOpen(current, 1, done) ?? null) : tourIds[Math.max(0, index - 1)];
    if (!next || next === current && direction === 1) { finish(); return; }
    setCurrent(next);
    setStatus(steps.find(item => item.id === next)?.title ?? "");
  }

  function finish() {
    setTipPlacement(null);
    setMode("card");
    setCurrent(null);
    setStatus("Tour finished");
  }

  function skip() {
    if (current && !allDone) { setResumeAt(current); onSkip?.(current); }
    setTipPlacement(null);
    setMode("card");
    setCurrent(null);
    setStatus("Tour skipped. You can resume it from the checklist.");
  }

  // Escape skips from anywhere in the block, including the highlighted control.
  function onShellKey(event: ReactKeyboardEvent<HTMLDivElement>) {
    if (event.key === "Escape" && mode === "tip") { event.preventDefault(); skip(); }
  }

  const act = (id: string, run: () => void) => { run(); complete(id); };
  const titleId = `${uid}-title`;
  const stepIndex = step ? tourIds.indexOf(step.id) : -1;
  const shellTransition = reduce || !settled ? { duration: 0 } : fly;

  return <div className={`${styles.root} ${className ?? ""}`} onKeyDown={onShellKey}>
    <div ref={stageRef} className={styles.stage}>
      <div className={styles.app}>
        <header className={styles.topbar}>
          <span className={styles.brand}><span className={styles.mark} aria-hidden="true" />Northwind</span>
          <label className={styles.search}><Search size={14} aria-hidden="true" /><input type="search" placeholder="Search" aria-label="Search projects" /></label>
          <span className={styles.spacer} />
          <button type="button" className={styles.iconButton} data-tour="notifications" aria-label={is("notifications") ? "Notifications, tuned" : "Notifications, 3 unread"} onClick={() => act("notifications", () => undefined)}>
            <Bell size={16} aria-hidden="true" />
            <AnimatePresence>{!is("notifications") && <motion.span className={styles.badge} exit={{ scale: 0, opacity: 0 }} transition={{ duration: reduce ? 0 : motionTokens.duration.exit, ease: enterEase }} />}</AnimatePresence>
          </button>
          <button type="button" className={styles.invite} data-tour="invite" onClick={() => act("invite", () => setTeam(list => list.includes(invitee) ? list : [...list, invitee]))}>
            <span className={styles.faces}>
              <AnimatePresence initial={false}>{team.map(id => { const item = person(id); return <motion.span key={id} className={styles.face} layout={!reduce} initial={reduce ? false : { opacity: 0, scale: .5 }} animate={{ opacity: 1, scale: 1 }} transition={reduce ? { duration: 0 } : motionTokens.spring.snappy}><Image src={item.src} unoptimized={fromArc(item.src)} alt={item.name} width={20} height={20} /></motion.span>; })}</AnimatePresence>
            </span>
            <UserPlus size={14} aria-hidden="true" /><span className={styles.hideSmall}>Invite</span>
          </button>
          <button type="button" className={styles.newProject} data-tour="create"
            onClick={() => act("create", () => setProjects(list => list.some(item => item.id === "new") ? list : [{ id: "new", name: "Untitled project", status: "Just created", tone: "muted", due: "No date", people: ["emma-collins"] }, ...list]))}>
            <Plus size={15} aria-hidden="true" /><span className={styles.hideSmall}>New project</span>
          </button>
        </header>
        <div className={styles.body}>
          <nav className={styles.side} aria-label="App">
            {navItems.map(item => <button key={item.label} type="button" className={styles.navItem} aria-current={nav === item.label ? "page" : undefined} onClick={() => setNav(item.label)}><item.icon size={15} aria-hidden="true" />{item.label}</button>)}
          </nav>
          <main className={styles.main}>
            <div className={styles.mainHead}><h3>Projects</h3><span>{projects.length} active</span></div>
            <ul className={styles.projects}>
              <AnimatePresence initial={false}>{projects.map(project => <ProjectCard key={project.id} project={project} fresh={project.id === "new"} />)}</AnimatePresence>
              <motion.li layout={!reduce} className={styles.connect} data-tour="github" transition={reduce ? { duration: 0 } : motionTokens.spring.smooth}>
                <svg className={styles.github} width="18" height="18" viewBox="0 0 16 16" aria-hidden="true"><path fill="currentColor" d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27s1.36.09 2 .27c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8Z" /></svg>
                <span className={styles.connectText}><strong>GitHub</strong><span>{is("github") ? "northwind-studio, 14 repositories" : "Link pull requests to tasks"}</span></span>
                <button type="button" className={styles.connectButton} data-done={is("github") ? "" : undefined} onClick={() => act("github", () => undefined)} disabled={is("github")}>{is("github") ? <><Check size={14} aria-hidden="true" />Connected</> : "Connect"}</button>
              </motion.li>
            </ul>
          </main>
        </div>
      </div>

      {/* Spotlight: an iris that closes onto the target and opens back to the whole app when the tour ends. */}
      {placement && <motion.div className={styles.spot} aria-hidden="true" initial={false}
        animate={placement.spot ? { x: placement.spot.x, y: placement.spot.y, width: placement.spot.width, height: placement.spot.height, opacity: 1 } : { x: -40, y: -40, width: stage.width + 80, height: stage.height + 80, opacity: 0 }}
        transition={reduce ? { duration: motionTokens.duration.fast } : { ...fly, opacity: { duration: motionTokens.duration.considered, ease: enterEase } }} />}


      {placement && <motion.div className={styles.shell} data-mode={mode} role={mode === "tip" ? "dialog" : "region"} aria-labelledby={titleId} initial={false}
        animate={{ x: placement.shell.x, y: placement.shell.y, width: placement.shell.width, height: placement.shell.height, borderRadius: mode === "mini" ? 20 : 14 }} transition={shellTransition}>
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.div key={mode === "tip" ? `tip-${current}` : mode} ref={measureContent} className={styles.content} data-mode={mode}
            initial={reduce ? { opacity: 0 } : { opacity: 0, filter: "blur(4px)" }} animate={{ opacity: 1, filter: "blur(0px)" }}
            exit={reduce ? { opacity: 0, transition: { duration: motionTokens.duration.instant } } : { opacity: 0, filter: "blur(4px)", transition: { duration: motionTokens.duration.fast, ease: enterEase } }}
            transition={{ duration: reduce ? motionTokens.duration.instant : motionTokens.duration.standard, ease: enterEase, delay: reduce ? 0 : .06 }}>
            {mode === "mini" && <button type="button" className={styles.miniButton} onClick={() => setMode("card")} aria-expanded="false">
              <Ring value={progress} size={20} />
              <span id={titleId}>Get started</span>
              <span className={styles.count}>{completed.length}/{steps.length}</span>
              <ChevronUp size={14} aria-hidden="true" />
            </button>}

            {mode === "card" && <>
              <div className={styles.cardHead}>
                <Ring value={progress} size={30} />
                <span className={styles.cardTitle}><strong id={titleId}>{allDone ? "You are all set" : "Get started"}</strong><span>{completed.length} of {steps.length} done</span></span>
                <button type="button" className={styles.ghostIcon} onClick={() => setMode("mini")} aria-label="Minimize checklist"><Minus size={15} aria-hidden="true" /></button>
              </div>
              <ol className={styles.checklist}>
                {steps.map(item => { const done = is(item.id); return <li key={item.id} className={styles.checkItem} data-done={done ? "" : undefined}>
                  <span className={styles.checkMark} aria-hidden="true">{done && <motion.svg viewBox="0 0 16 16" width="16" height="16"><motion.path d="M4.5 8.5 7 11l4.5-5" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" initial={{ pathLength: reduce ? 1 : 0 }} animate={{ pathLength: 1 }} transition={{ duration: reduce ? 0 : motionTokens.duration.standard, ease: enterEase }} /></motion.svg>}</span>
                  <span className={styles.checkLabel}>{item.title}<span className={styles.srOnly}>{done ? ", done" : ""}</span></span>
                  {!done && item.target && <button type="button" className={styles.showMe} onClick={() => start(item.id)} aria-label={`Show me how to ${item.title.toLowerCase()}`}>Show me<ArrowRight size={13} aria-hidden="true" /></button>}
                </li>; })}
              </ol>
              <div className={styles.cardFoot}>
                {allDone
                  ? <Button type="button" size="sm" variant="secondary" onClick={() => setMode("mini")}>Dismiss</Button>
                  : <Button ref={primary} type="button" size="sm" onClick={() => start()}>{resumeAt ? "Resume tour" : "Start tour"}</Button>}
              </div>
            </>}

            {mode === "tip" && step && <>
              <div className={styles.tipHead}>
                <span className={styles.stepCount}>Step {stepIndex + 1} of {tourIds.length}</span>
                <button type="button" className={styles.ghostIcon} onClick={skip} aria-label="Skip tour"><X size={15} aria-hidden="true" /></button>
              </div>
              <h3 id={titleId} className={styles.tipTitle}>{step.title}</h3>
              <p className={styles.tipBody}>{step.body}</p>
              <AnimatePresence initial={false}>{is(step.id) && <motion.p className={styles.tipDone} initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} transition={reduce ? { duration: 0 } : motionTokens.spring.smooth}><Check size={14} aria-hidden="true" />Done</motion.p>}</AnimatePresence>
              <div className={styles.tipFoot}>
                <span className={styles.dots} aria-hidden="true">{tourIds.map(id => <span key={id} data-active={id === current ? "" : undefined} data-done={is(id) ? "" : undefined} />)}</span>
                <Button type="button" size="sm" variant="ghost" onClick={() => advance(-1)} disabled={stepIndex <= 0}>Back</Button>
                <Button ref={primary} type="button" size="sm" onClick={() => advance(1)}>{nextOpen(current, 1) ? "Next" : "Finish"}</Button>
              </div>
            </>}
          </motion.div>
        </AnimatePresence>
      </motion.div>}
    </div>
    <p className={styles.srOnly} role="status" aria-live="polite">{status}</p>
  </div>;
}

export default OnboardingTour;
