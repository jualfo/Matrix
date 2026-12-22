"use client";

import { useEffect, useId, useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import { AnimatePresence, animate, motion, useMotionValue, useMotionValueEvent, useReducedMotion } from "motion/react";
import { ArrowDownLeft01Icon, ArrowLeftRightIcon, ArrowUpRight01Icon, Notification02Icon, Tick02Icon, CloudIcon, CreditCardIcon, ViewIcon, ViewOffIcon, BankIcon, PanelsTopLeftIcon, Add01Icon, ReceiptTextIcon, Search01Icon, SentIcon, TypeIcon, Cancel01Icon, Wallet01Icon, ArrowRight01Icon } from "@hugeicons/core-free-icons";
import { Icon } from "../../lib/icons";
import { Button } from "../../button/button";
import { DropdownMenu } from "../../dropdown-menu/dropdown-menu";
import { Popover, PopoverTrigger, PopoverContent } from "../../popover/popover";
import SegmentedControl from "../../segmented-control/segmented-control";
import { motionTokensV2 as motionTokens } from "../../lib/motion-tokens";
import styles from "./wallet-card.module.css";

type WalletId = "main" | "reserve";
type Action = "deposit" | "send" | "swap" | "buy" | null;
type EntryKind = "payment" | "tools" | "license" | "hosting" | "investment" | "transfer" | "deposit" | "send";
type Entry = { id: string; wallet: WalletId; title: string; detail: string; cents: number; kind: EntryKind };
const initialEntries: Entry[] = [
  { id: "client", wallet: "main", title: "Client payment", detail: "18 Sep · Studio North", cents: 85000, kind: "payment" },
  { id: "tools", wallet: "main", title: "Workspace tools", detail: "16 Sep · Subscription", cents: -4800, kind: "tools" },
  { id: "type", wallet: "main", title: "Type license", detail: "14 Sep · Purchase", cents: -1200, kind: "license" },
  { id: "hosting", wallet: "main", title: "Website hosting", detail: "10 Sep · Cloud plan", cents: -2400, kind: "hosting" },
  { id: "invoice", wallet: "main", title: "Design retainer", detail: "8 Sep · Forma Studio", cents: 125000, kind: "payment" },
  { id: "reserve", wallet: "reserve", title: "Monthly allocation", detail: "12 Sep · From main wallet", cents: 50000, kind: "transfer" },
];
const entryIcons = { payment: ReceiptTextIcon, tools: PanelsTopLeftIcon, license: TypeIcon, hosting: CloudIcon, investment: BankIcon, transfer: ArrowLeftRightIcon, deposit: Add01Icon, send: SentIcon } satisfies Record<EntryKind, typeof ReceiptTextIcon>;
const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const format = (cents: number) => money.format(cents / 100);
const actionLabels: Record<Exclude<Action, null>, string> = { deposit: "Deposit", send: "Send", swap: "Swap", buy: "Buy" };

function parseAmount(value: string) {
  if (!/^\d+(?:\.\d{1,2})?$/.test(value.trim())) return null;
  const cents = Math.round(Number(value) * 100);
  return Number.isSafeInteger(cents) && cents > 0 && cents <= 100_000_000 ? cents : null;
}

function AnimatedAmount({ cents }: { cents: number }) {
  const reduce = useReducedMotion();
  const value = useMotionValue(cents);
  const [display, setDisplay] = useState(cents);
  useMotionValueEvent(value, "change", latest => setDisplay(Math.round(latest)));
  useEffect(() => {
    if (reduce) {
      value.set(cents);
      return;
    }
    // motion: a balance counting to its new value, a number drawing in.
    const animation = animate(value, cents, { duration: motionTokens.duration.standard, ease: motionTokens.ease.standard });
    return () => animation.stop();
  }, [cents, reduce, value]);
  return <>{format(reduce ? cents : display)}</>;
}

/** True unless <html> carries data-arc-version="1". v2 draws the balance line in on each range and wallet change. */
const watchArcVersion = (onChange: () => void) => {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-arc-version"] });
  return () => observer.disconnect();
};
const useArcV2 = () => useSyncExternalStore(watchArcVersion, () => document.documentElement.dataset.arcVersion !== "1", () => false);

export interface WalletCardProps { initialBalanceCents?: number }

/** A local wallet preview. All actions update sample state only. */
export function WalletCard({ initialBalanceCents = 1_248_032 }: WalletCardProps) {
  const reduce = useReducedMotion();
  const v2 = useArcV2();
  const [wallet, setWallet] = useState<WalletId>("main");
  const [balances, setBalances] = useState<Record<WalletId, number>>({ main: initialBalanceCents, reserve: 285_000 });
  const [entries, setEntries] = useState(initialEntries);
  const [range, setRange] = useState("month");
  const [point, setPoint] = useState<number | null>(null);
  const [showAll, setShowAll] = useState(false);
  const [noticeOpen, setNoticeOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [hidden, setHidden] = useState(false);
  const [action, setAction] = useState<Action>(null);
  const [amount, setAmount] = useState("");
  const [recipient, setRecipient] = useState("");
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");
  // The detail area animates its real height to whichever panel it holds, so the footer glides instead of jumping between panels.
  const detailContent = useRef<HTMLDivElement>(null);
  const [detailHeight, setDetailHeight] = useState<number | null>(null);
  useEffect(() => {
    const node = detailContent.current;
    if (!node) return;
    const observer = new ResizeObserver(() => setDetailHeight(node.offsetHeight));
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  const panelTransition = reduce ? { duration: 0 } : { duration: motionTokens.duration.exit, ease: motionTokens.ease.standard };
  const actionRefs = useRef<Partial<Record<Exclude<Action, null>, HTMLButtonElement | null>>>({});
  const panelId = useId();
  const errorId = useId();
  const walletName = wallet === "main" ? "Main wallet" : "Reserve wallet";
  const otherName = wallet === "main" ? "Reserve wallet" : "Main wallet";
  const otherWallet: WalletId = wallet === "main" ? "reserve" : "main";
  const visibleEntries = entries.filter(entry => entry.wallet === wallet && `${entry.title} ${entry.detail}`.toLowerCase().includes(search.trim().toLowerCase())).slice(0, showAll ? undefined : 3);
  const history = (range === "week" ? [0.87, .89, .88, .94, .92, .96, 1] : range === "year" ? [.58, .64, .61, .7, .68, .76, .74, .83, .8, .9, .93, 1] : [.84, .85, .83, .88, .87, .9, .88, .94, .92, .96, .95, 1]).map(value => Math.round(balances[wallet] * value));
  const chartY = (value: number) => 104 - (value - Math.min(...history)) / Math.max(1, Math.max(...history) - Math.min(...history)) * 88;
  const chartPoints = history.map((value, index) => `${index / (history.length - 1) * 560},${chartY(value)}`).join(" ");
  const monthChange = entries.filter(entry => entry.wallet === wallet).reduce((sum, entry) => sum + entry.cents, 0);

  function openAction(next: Exclude<Action, null>) {
    setAction(next); setAmount(""); setRecipient(""); setError(""); setFeedback(""); setNoticeOpen(false);
  }
  function record(entry: Entry, balanceDelta: Partial<Record<WalletId, number>>) {
    setEntries(current => [entry, ...current]);
    setBalances(current => ({ main: current.main + (balanceDelta.main ?? 0), reserve: current.reserve + (balanceDelta.reserve ?? 0) }));
    if (action) actionRefs.current[action]?.focus();
    setAction(null); setAmount(""); setRecipient(""); setError("");
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!action) return;
    const cents = parseAmount(amount);
    if (cents === null) { setError("Enter an amount between $0.01 and $1,000,000.00."); return; }
    if (action !== "deposit" && cents > balances[wallet]) { setError("The amount is above the available balance."); return; }
    if (action === "send" && !recipient.trim()) { setError("Enter a recipient name."); return; }
    const id = `demo-${Date.now()}`;
    if (action === "swap") {
      record({ id, wallet, title: `Moved to ${otherName}`, detail: "Just now · Transfer", cents: -cents, kind: "transfer" }, { [wallet]: -cents, [otherWallet]: cents });
      setEntries(current => [{ id: `${id}-in`, wallet: otherWallet, title: `From ${walletName}`, detail: "Just now · Transfer", cents, kind: "transfer" }, ...current]);
      setFeedback(`${format(cents)} moved to ${otherName}.`);
      return;
    }
    const delta = action === "deposit" ? cents : -cents;
    const title = action === "deposit" ? "Deposit" : action === "send" ? `To ${recipient.trim()}` : "Index fund purchase";
    record({ id, wallet, title, detail: "Just now · Activity", cents: delta, kind: action === "deposit" ? "deposit" : action === "send" ? "send" : "investment" }, { [wallet]: delta });
    setFeedback(`${format(cents)} ${action === "deposit" ? "added" : action === "send" ? "sent" : "used to buy shares"}.`);
  }
  function simulate() {
    record({ id: `sample-${Date.now()}`, wallet, title: "Added funds", detail: "Just now · Activity", cents: 12450, kind: "deposit" }, { [wallet]: 12450 });
    setFeedback(`${format(12450)} added to ${walletName}.`);
  }

  return <section className={styles.wallet} aria-label="Wallet preview">
    <div className={styles.topRow}>
      <DropdownMenu label={walletName} icon={<Icon icon={Wallet01Icon} size={16} />} items={(["main", "reserve"] as const).map(id => ({ label: `${id === "main" ? "Main wallet" : "Reserve wallet"} · ${hidden ? "••••" : format(balances[id])}`, icon: wallet === id ? <Icon icon={Tick02Icon} size={16} /> : <Icon icon={Wallet01Icon} size={16} />, onSelect: () => { setWallet(id); setAction(null); setFeedback(""); setPoint(null); } }))} />
      <div className={styles.topActions}>
        <Button size="sm" variant="ghost" type="button" className={styles.iconButton} aria-label={searchOpen ? "Close activity search" : "Search activity"} aria-expanded={searchOpen} onClick={() => { setSearchOpen(value => !value); setAction(null); setSearch(""); setNoticeOpen(false); }}>{searchOpen ? <Icon icon={Cancel01Icon} size={18} /> : <Icon icon={Search01Icon} size={18} />}</Button>
        <Popover open={noticeOpen} onOpenChange={setNoticeOpen}><PopoverTrigger asChild><Button size="sm" variant="ghost" type="button" className={styles.iconButton} aria-label="Notifications"><Icon icon={Notification02Icon} size={18} /><span className={styles.noticeDot} /></Button></PopoverTrigger><PopoverContent align="end" className={styles.notice}><strong>Wallet updates</strong><span>{feedback || "Your $850.00 payment from Studio North arrived on 18 September."}</span><small>Demo notification · No live account connected</small></PopoverContent></Popover>
      </div>
    </div>

    <div className={styles.balanceArea}>
      <div className={styles.balanceLabel}>{point === null ? "Available balance" : `${range === "week" ? "Day" : range === "year" ? "Month" : "September"} ${point + 1}`} <Button size="sm" variant="ghost" type="button" aria-label={hidden ? "Show balance" : "Hide balance"} onClick={() => setHidden(value => !value)}>{hidden ? <Icon icon={ViewOffIcon} size={16} /> : <Icon icon={ViewIcon} size={16} />}</Button></div>
      <div className={styles.balance} aria-live="polite">{hidden ? <span className={styles.hiddenBalance} aria-label="Balance hidden"><span aria-hidden="true">$ ••••••</span></span> : <AnimatedAmount cents={point === null ? balances[wallet] : history[point]} />}</div>
      <div className={styles.balanceMeta}><span className={`v2-badge ${styles.changePill}`} data-tone={monthChange < 0 ? "red" : "green"}>{monthChange >= 0 ? <Icon icon={ArrowUpRight01Icon} size={16} /> : <Icon icon={ArrowDownLeft01Icon} size={16} />}{hidden ? "••••" : <>{monthChange >= 0 ? "+" : "−"}<AnimatedAmount cents={Math.abs(monthChange)} /></>}<span>this month</span></span><span className={styles.currency}>USD</span></div>
      <div className={styles.chart} onPointerLeave={() => setPoint(null)}>
        <svg viewBox="0 0 560 120" preserveAspectRatio="none" aria-hidden="true"><path className={styles.chartGuide} d="M0 30H560 M0 70H560 M0 110H560" />{v2
          // motion: the line draws in left to right (280ms) whenever the range or wallet changes, and the fill under it fades in behind it.
          ? <g key={`${wallet}-${range}`}><motion.polygon className={styles.chartArea} points={`0,120 ${chartPoints} 560,120`} initial={reduce ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: motionTokens.duration.standard, delay: reduce ? 0 : motionTokens.duration.instant, ease: motionTokens.ease.enter }} />
            <motion.polyline fill="none" stroke="var(--accent)" strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round" points={chartPoints} initial={reduce ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: motionTokens.duration.considered, ease: motionTokens.ease.enter }} /></g>
          : <motion.polyline fill="none" stroke="var(--accent)" strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round" initial={false} animate={{ points: chartPoints }} transition={reduce ? { duration: 0 } : { duration: motionTokens.duration.fast }} />}{point !== null && <><line x1={point / (history.length - 1) * 560} x2={point / (history.length - 1) * 560} y1="0" y2="120" stroke="var(--border-strong)" strokeDasharray="3 4" vectorEffect="non-scaling-stroke" /></>}</svg>
        {point !== null && <span className={styles.chartDot} style={{ left: `${point / (history.length - 1) * 100}%`, top: `${chartY(history[point]) / 120 * 100}%` }} aria-hidden="true" />}
        <input className={styles.chartScrubber} type="range" min="0" max={history.length - 1} value={point ?? history.length - 1} aria-label="Explore sample balance history" aria-valuetext={hidden ? "Balance hidden" : format(history[point ?? history.length - 1])} onChange={event => setPoint(Number(event.target.value))} onBlur={() => setPoint(null)} onPointerMove={event => { if (event.pointerType === "mouse") { const bounds = event.currentTarget.getBoundingClientRect(); setPoint(Math.max(0, Math.min(history.length - 1, Math.round((event.clientX - bounds.left) / bounds.width * (history.length - 1))))); } }} />
      </div>
      <div className={styles.chartFoot}><span>{range === "week" ? "Last 7 days" : range === "year" ? "Last 12 months" : "Last 30 days"}</span><SegmentedControl label="Balance history period" value={range} onValueChange={value => { setRange(value); setPoint(null); }} options={[{ value: "week", label: "1W" }, { value: "month", label: "1M" }, { value: "year", label: "1Y" }]} /></div>
    </div>

    <div className={styles.actions}>
      {(["send", "deposit", "swap", "buy"] as const).map(kind => {
        const glyph = kind === "send" ? ArrowUpRight01Icon : kind === "deposit" ? Add01Icon : kind === "swap" ? ArrowLeftRightIcon : CreditCardIcon;
        return <Button size="sm" variant="secondary" type="button" key={kind} ref={node => { actionRefs.current[kind] = node; }} aria-pressed={action === kind} aria-controls={panelId} className={styles.actionButton} onClick={() => action === kind ? setAction(null) : openAction(kind)}><span className={styles.actionLabel}><Icon icon={glyph} size={v2 ? 20 : 18} />{actionLabels[kind]}</span></Button>;
      })}
    </div>

    <motion.div className={styles.detail} id={panelId} initial={false} animate={{ height: detailHeight ?? "auto" }} transition={reduce ? { duration: 0 } : motionTokens.spring.smooth}>
      <div ref={detailContent} className={styles.detailContent}>
      <AnimatePresence mode="popLayout" initial={false}>
        {action ? <motion.div key={action} className={styles.actionPanel} initial={reduce ? false : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={reduce ? { opacity: 0 } : { opacity: 0, y: -4 }} transition={panelTransition}>
          <div className={styles.detailHeading}><div><h2>{actionLabels[action]}</h2><p>{action === "swap" ? `Move funds to ${otherName}.` : action === "buy" ? "Buy shares in an index fund." : action === "send" ? "Send a payment." : "Add funds to this wallet."}</p></div><Button size="sm" variant="ghost" type="button" className={styles.iconButton} aria-label="Close action" onClick={() => { actionRefs.current[action]?.focus(); setAction(null); setError(""); }}><Icon icon={Cancel01Icon} size={18} /></Button></div>
          <form className={styles.form} onSubmit={submit} noValidate>{action === "send" && <label>Recipient<input value={recipient} onChange={event => { setRecipient(event.target.value); setError(""); }} placeholder="e.g. Studio North" maxLength={48} /></label>}<label>Amount in USD<input autoFocus value={amount} onChange={event => { setAmount(event.target.value); setError(""); }} inputMode="decimal" placeholder="0.00" aria-invalid={Boolean(error)} aria-describedby={error ? errorId : undefined} /></label>{error && <p id={errorId} className={styles.error} role="alert">{error}</p>}<Button type="submit">{action === "swap" ? "Move funds" : action === "send" ? "Record payment" : action === "buy" ? "Buy shares" : "Add funds"} <Icon icon={ArrowUpRight01Icon} size={16} /></Button></form>
        </motion.div> : <motion.div key="activity" className={styles.activityPanel} initial={reduce ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={reduce ? { opacity: 0 } : { opacity: 0, y: -5 }} transition={panelTransition}>
          <div className={styles.detailHeading}><h2>{showAll ? "All activity" : "Recent activity"}</h2><Button size="sm" variant="ghost" type="button" className={styles.textButton} onClick={() => setShowAll(value => !value)}>{showAll ? "Show less" : "View all"}<Icon icon={ArrowRight01Icon} size={16} /></Button></div>
          <AnimatePresence initial={false}>{searchOpen && <motion.div key="search" className={styles.searchReveal} initial={reduce ? { opacity: 0 } : { opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={reduce ? { opacity: 0 } : { opacity: 0, height: 0 }} transition={reduce ? { duration: 0 } : motionTokens.spring.smooth}><label className={styles.searchField}><Icon icon={Search01Icon} size={16} /><input value={search} onChange={event => setSearch(event.target.value)} autoFocus placeholder="Search activity" aria-label="Search activity" /></label></motion.div>}</AnimatePresence>
          <ul className={styles.entries}><AnimatePresence initial={false}>{visibleEntries.map(entry => { const glyph = entryIcons[entry.kind]; return <motion.li key={entry.id} layout={reduce ? false : "position"} initial={reduce ? false : { opacity: 0, height: 0 }} animate={{ opacity: 1, height: 60 }} exit={reduce ? { opacity: 0 } : { opacity: 0, height: 0 }} transition={reduce ? { duration: 0 } : motionTokens.spring.smooth}><span className={styles.entryIcon} data-flow={entry.kind === "transfer" ? "transfer" : entry.cents >= 0 ? "incoming" : "outgoing"} aria-hidden="true"><Icon icon={glyph} size={18} /></span><span className={styles.entryText}><strong>{entry.title}</strong><small>{entry.detail}</small></span><span className={styles.entryAmount}>{entry.cents >= 0 ? "+" : "−"}{format(Math.abs(entry.cents))}</span></motion.li>; })}</AnimatePresence></ul>
          {visibleEntries.length === 0 && <p className={styles.empty}>No activity matches your search.</p>}
        </motion.div>}
      </AnimatePresence>
      </div>
    </motion.div>
    <div className={styles.foot}><span role="status" aria-live="polite">{feedback ? <><Icon icon={Tick02Icon} size={16} /> {feedback}</> : "Demo wallet"}</span><Button size="sm" variant="ghost" type="button" onClick={simulate}><Icon icon={Add01Icon} size={16} /> Add $124.50</Button></div>
  </section>;
}

export default WalletCard;
