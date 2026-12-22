"use client";

import { useEffect, useRef } from "react";
import type { ReactNode, RefObject } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import type { Transition } from "motion/react";
import { Banknote, BellRing, CircleAlert, CircleCheck, Clock3, FilePen, Landmark } from "./invoice-studio-icons";
import { Badge } from "../../badge/badge";
import type { BadgeTone } from "../../badge/badge";
import { ScreenShellMark } from "../../screen-shell/screen-shell";
import { motionTokensV2 as motionTokens } from "../../lib/motion-tokens";
import { money, stateNames } from "./invoice-studio-data";
import type { InvoiceClient, InvoiceState, PaymentMethod } from "./invoice-studio-data";
import styles from "./invoice-studio.module.css";

/* Small local parts: edge fades, rolling money, the status badge, client marks, activity glyphs and payment marks.
 * Controls (buttons, fields, selects, switches, segmented controls, checkboxes) come from Arc's components. */

export const cx = (...names: (string | false | null | undefined)[]) => names.filter(Boolean).join(" ");
export const instant: Transition = { duration: 0 };
export type Bezier = [number, number, number, number];
export const easeEnter = [...motionTokens.ease.enter] as Bezier;
export const easeExit = [...motionTokens.ease.exit] as Bezier;

/** Marks a scroller's cut edges with data-fade-top and data-fade-bottom, without re-rendering. */
export function useEdgeFade<T extends HTMLElement>(): RefObject<T | null> {
  const ref = useRef<T>(null);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const update = () => {
      element.toggleAttribute("data-fade-top", element.scrollTop > 1);
      element.toggleAttribute("data-fade-bottom", element.scrollTop + element.clientHeight < element.scrollHeight - 1);
    };
    update();
    element.addEventListener("scroll", update, { passive: true });
    const observer = new ResizeObserver(update);
    observer.observe(element);
    for (const child of element.children) observer.observe(child);
    const mutations = new MutationObserver(update);
    mutations.observe(element, { childList: true, subtree: true });
    return () => { element.removeEventListener("scroll", update); observer.disconnect(); mutations.disconnect(); };
  }, []);
  return ref;
}

/** A money value that rolls once when it changes: the old figure lifts away as the new one settles. Tabular, right aligned. */
export function Money({ value, className, code }: { value: number; className?: string; code?: string }) {
  const reduce = useReducedMotion();
  const text = money(value, code);
  return <span className={cx(styles.roll, className)}>
    <AnimatePresence initial={false} mode="popLayout">
      <motion.span key={text} className={styles.rollValue}
        initial={reduce ? false : { opacity: 0, y: 5, filter: `blur(${motionTokens.blur.subtle}px)` }}
        animate={{ opacity: 1, y: 0, filter: "blur(0px)", transition: reduce ? instant : { duration: motionTokens.duration.standard, ease: easeEnter } }}
        exit={reduce ? { opacity: 0, transition: instant } : { opacity: 0, y: -5, filter: `blur(${motionTokens.blur.subtle}px)`, transition: { duration: motionTokens.duration.exit, ease: easeExit } }}>
        {text}
      </motion.span>
    </AnimatePresence>
  </span>;
}

/** Each status has its own glyph and colour, so it never leans on a coloured dot. */
export const stateIcons: Record<InvoiceState, typeof Clock3> = { draft: FilePen, open: Clock3, overdue: CircleAlert, paid: CircleCheck };
const stateBadgeTones: Record<InvoiceState, BadgeTone> = { draft: "neutral", open: "info", overdue: "danger", paid: "success" };

export function StatusTag({ state }: { state: InvoiceState }) {
  const Icon = stateIcons[state];
  return <Badge className="v2-badge" data-tone={state === "paid" ? "green" : state === "overdue" ? "red" : state === "open" ? "blue" : "neutral"} tone={stateBadgeTones[state]} size="sm" icon={<Icon size={12} strokeWidth={1.75} />}>{stateNames[state]}</Badge>;
}

/** The glyph beside an activity event that has no person: reminders, transfers and deposits. */
export function EventGlyph({ text }: { text: string }) {
  const Icon = /reminder/i.test(text) ? BellRing : /bank transfer/i.test(text) ? Landmark : /check/i.test(text) ? Banknote : Clock3;
  return <span className={styles.eventGlyph} aria-hidden="true"><Icon size={14} strokeWidth={1.75} /></span>;
}

export function ClientMark({ client, size = 28 }: { client: InvoiceClient; size?: number }) {
  return <ScreenShellMark name={client.name} tone={client.tone} variant={client.mark} size={size} />;
}

/* ------------------------------------------------------------------ Payment marks */

/* Simple Icons paths (CC0) for Stripe, Apple and Google, drawn in currentColor so they sit quietly in both themes.
 * They are sample content, not an endorsement. Bank transfers use a plain stroke glyph. */
const brandPaths: Record<Exclude<PaymentMethod, "bank">, string> = {
  card: "M13.976 9.15c-2.172-.806-3.356-1.426-3.356-2.409 0-.831.683-1.305 1.901-1.305 2.227 0 4.515.858 6.09 1.631l.89-5.494C18.252.975 15.697 0 12.165 0 9.667 0 7.589.654 6.104 1.872 4.56 3.147 3.757 4.992 3.757 7.218c0 4.039 2.467 5.76 6.476 7.219 2.585.92 3.445 1.574 3.445 2.583 0 .98-.84 1.545-2.354 1.545-1.875 0-4.965-.921-6.99-2.109l-.9 5.555C5.175 22.99 8.385 24 11.714 24c2.641 0 4.843-.624 6.328-1.813 1.664-1.305 2.525-3.236 2.525-5.732 0-4.128-2.524-5.851-6.594-7.305h.003z",
  applePay: "M12.152 6.896c-.948 0-2.415-1.078-3.96-1.04-2.04.027-3.91 1.183-4.961 3.014-2.117 3.675-.546 9.103 1.519 12.09 1.013 1.454 2.208 3.09 3.792 3.039 1.52-.065 2.09-.987 3.935-.987 1.831 0 2.35.987 3.96.948 1.637-.026 2.676-1.48 3.676-2.948 1.156-1.688 1.636-3.325 1.662-3.415-.039-.013-3.182-1.221-3.22-4.857-.026-3.04 2.48-4.494 2.597-4.559-1.429-2.09-3.623-2.324-4.39-2.376-2-.156-3.675 1.09-4.61 1.09zM15.53 3.83c.843-1.012 1.4-2.427 1.245-3.83-1.207.052-2.662.805-3.532 1.818-.78.896-1.454 2.338-1.273 3.714 1.338.104 2.715-.688 3.559-1.701",
  googlePay: "M12.48 10.92v3.28h7.84c-.24 1.84-.853 3.187-1.787 4.133-1.147 1.147-2.933 2.4-6.053 2.4-4.827 0-8.6-3.893-8.6-8.72s3.773-8.72 8.6-8.72c2.6 0 4.507 1.027 5.907 2.347l2.307-2.307C18.747 1.44 16.133 0 12.48 0 5.867 0 .307 5.387.307 12s5.56 12 12.173 12c3.573 0 6.267-1.173 8.373-3.36 2.16-2.16 2.84-5.213 2.84-7.667 0-.76-.053-1.467-.173-2.053H12.48z",
};

export function PaymentMark({ method, size = 16 }: { method: PaymentMethod; size?: number }) {
  if (method === "bank") return <Landmark size={size} strokeWidth={1.75} className={styles.brandMark} aria-hidden="true" />;
  return <svg viewBox="0 0 24 24" width={size} height={size} className={styles.brandMark} aria-hidden="true" focusable="false"><path d={brandPaths[method]} fill="currentColor" /></svg>;
}

export const methodNames: Record<PaymentMethod, string> = { card: "Card through Stripe", applePay: "Apple Pay", googlePay: "Google Pay", bank: "Bank transfer" };
export const methodDetails: Record<PaymentMethod, string> = { card: "Comisión del procesador", applePay: "Por el procesador de pagos", googlePay: "Por el procesador de pagos", bank: "Transferencia, sin comisión" };

/** A visually hidden polite live region. */
export function LiveText({ children }: { children: ReactNode }) {
  return <p className={styles.srOnly} role="status" aria-live="polite">{children}</p>;
}
