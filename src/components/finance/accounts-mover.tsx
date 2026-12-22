"use client";

import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, animate, motion, useMotionValue, useMotionValueEvent, useReducedMotion } from "motion/react";
import { ArrowDownLeft01Icon, ArrowLeftRightIcon, ArrowUpRight01Icon, Tick02Icon, CreditCardIcon, ViewIcon, ViewOffIcon, ReceiptTextIcon, Search01Icon, Cancel01Icon, Wallet01Icon, ArrowRight01Icon, Delete02Icon } from "@hugeicons/core-free-icons";
import { Icon } from "@/components/arc/lib/icons";
import { Button } from "@/components/arc/button/button";
import { DropdownMenu } from "@/components/arc/dropdown-menu/dropdown-menu";
import SegmentedControl from "@/components/arc/segmented-control/segmented-control";
import { motionTokensV2 as motionTokens } from "@/components/arc/lib/motion-tokens";
import styles from "@/components/arc/blocks/wallet-card/wallet-card.module.css";
import { deleteTransfer, saveTransfer } from "@/lib/actions/finance";

export type MoverAccount = { id: string; name: string; kind: "bank" | "credit" | "debit" | "cash" | "wallet"; currency: "DOP" | "USD"; balance: number; last4: string | null };
/** Un movimiento de la cuenta: delta en su moneda (positivo entra / baja la deuda en una tarjeta). */
export type MoverEntry = { id: string; accountId: string; date: string; title: string; detail: string; amount: number; kind: "income" | "expense" | "transfer"; transferId?: string };

type Action = "move" | "pay" | null;
const fmt = (n: number, c: string) => new Intl.NumberFormat("es-DO", { style: "currency", currency: c }).format(n);

function AnimatedAmount({ value: target, currency }: { value: number; currency: string }) {
  const reduce = useReducedMotion();
  const value = useMotionValue(target);
  const [display, setDisplay] = useState(target);
  useMotionValueEvent(value, "change", (v) => setDisplay(v));
  useEffect(() => {
    if (reduce) return void value.set(target);
    const a = animate(value, target, { duration: motionTokens.duration.standard, ease: motionTokens.ease.standard });
    return () => a.stop();
  }, [target, reduce, value]);
  return <>{fmt(reduce ? target : display, currency)}</>;
}

const today = () => new Date(Date.now() - 4 * 3600_000).toISOString().slice(0, 10);
const shift = (d: string, days: number) => new Date(new Date(`${d}T12:00:00Z`).getTime() + days * 86400_000).toISOString().slice(0, 10);

/**
 * Movimientos entre cuentas (Arc wallet-card con datos reales): saldo y su historia, mover dinero entre
 * cuentas propias o pagar una tarjeta, y la actividad de cada cuenta.
 */
export function AccountsMover({ accounts, entries, initialId }: { accounts: MoverAccount[]; entries: MoverEntry[]; initialId?: string }) {
  const router = useRouter();
  const reduce = useReducedMotion();
  const [walletId, setWalletId] = useState(initialId ?? accounts[0]?.id);
  const acc = accounts.find((a) => a.id === walletId) ?? accounts[0];
  const [range, setRange] = useState("month");
  const [point, setPoint] = useState<number | null>(null);
  const [showAll, setShowAll] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [hidden, setHidden] = useState(false);
  const [action, setAction] = useState<Action>(null);
  const [amount, setAmount] = useState("");
  const [amountTo, setAmountTo] = useState("");
  const [target, setTarget] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");
  const [busy, setBusy] = useState(false);
  const detailContent = useRef<HTMLDivElement>(null);
  const [detailHeight, setDetailHeight] = useState<number | null>(null);
  useEffect(() => {
    const node = detailContent.current;
    if (!node) return;
    const o = new ResizeObserver(() => setDetailHeight(node.offsetHeight));
    o.observe(node);
    return () => o.disconnect();
  }, []);
  const panelId = useId();
  const errorId = useId();
  const panelTransition = reduce ? { duration: 0 } : { duration: motionTokens.duration.exit, ease: motionTokens.ease.standard };

  const mine = useMemo(() => entries.filter((e) => e.accountId === acc?.id).sort((a, b) => b.date.localeCompare(a.date)), [entries, acc?.id]);
  // Historia del saldo: se parte del saldo de hoy y se deshacen los movimientos hacia atrás.
  const history = useMemo(() => {
    if (!acc) return [0, 0];
    const t = today();
    const marks = range === "week" ? [...Array(7)].map((_, i) => shift(t, i - 6)) : range === "year" ? [...Array(12)].map((_, i) => shift(t, (i - 11) * 30)) : [...Array(12)].map((_, i) => shift(t, Math.round((i - 11) * 2.5)));
    const sign = acc.kind === "credit" ? -1 : 1;
    return marks.map((m) => acc.balance - sign * mine.filter((e) => e.date > m).reduce((s, e) => s + e.amount, 0));
  }, [acc, mine, range]);
  if (!acc) return null;
  const min = Math.min(...history), max = Math.max(...history);
  const chartY = (v: number) => 104 - ((v - min) / Math.max(1, max - min)) * 88;
  const chartPoints = history.map((v, i) => `${(i / (history.length - 1)) * 560},${chartY(v)}`).join(" ");
  const monthStart = today().slice(0, 8) + "01";
  const monthChange = mine.filter((e) => e.date >= monthStart).reduce((s, e) => s + e.amount, 0);
  const visible = mine.filter((e) => `${e.title} ${e.detail}`.toLowerCase().includes(search.trim().toLowerCase())).slice(0, showAll ? 40 : 4);
  const others = accounts.filter((a) => a.id !== acc.id && (action !== "pay" || a.kind === "credit"));
  const dest = accounts.find((a) => a.id === target);
  const crossCurrency = !!dest && dest.currency !== acc.currency;

  function openAction(next: Exclude<Action, null>) {
    setAction(next);
    setAmount("");
    setAmountTo("");
    setNote("");
    setError("");
    setFeedback("");
    const first = accounts.find((a) => a.id !== acc.id && (next !== "pay" || a.kind === "credit"));
    setTarget(first?.id ?? "");
  }

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const n = Number(amount.replace(",", "."));
    if (!(n > 0)) return setError("Escribe un monto mayor que 0.");
    if (!dest) return setError(action === "pay" ? "No tienes tarjetas de crédito a las que pagar." : "Elige la cuenta destino.");
    const fd = new FormData();
    fd.set("fromAccountId", acc.id);
    fd.set("toAccountId", dest.id);
    fd.set("amount", String(n));
    if (crossCurrency) fd.set("amountTo", amountTo.replace(",", "."));
    fd.set("date", today());
    fd.set("note", note || (action === "pay" ? `Pago de ${dest.name}` : ""));
    setBusy(true);
    const r = await saveTransfer(undefined, fd);
    setBusy(false);
    if (r?.error) return setError(r.error);
    setFeedback(`${fmt(n, acc.currency)} ${action === "pay" ? "pagados a" : "movidos a"} ${dest.name}.`);
    setAction(null);
    router.refresh();
  }

  return (
    <section className={styles.wallet} aria-label="Movimientos entre cuentas">
      <div className={styles.topRow}>
        <DropdownMenu
          label={acc.name}
          icon={<Icon icon={acc.kind === "credit" || acc.kind === "debit" ? CreditCardIcon : Wallet01Icon} size={16} />}
          items={accounts.map((a) => ({
            label: `${a.name}${a.last4 ? ` ··${a.last4}` : ""} · ${hidden ? "••••" : fmt(a.balance, a.currency)}`,
            icon: a.id === acc.id ? <Icon icon={Tick02Icon} size={16} /> : <Icon icon={Wallet01Icon} size={16} />,
            onSelect: () => {
              setWalletId(a.id);
              setAction(null);
              setFeedback("");
              setPoint(null);
            },
          }))}
        />
        <div className={styles.topActions}>
          <Button size="sm" variant="ghost" type="button" className={styles.iconButton} aria-label={searchOpen ? "Cerrar búsqueda" : "Buscar movimientos"} aria-expanded={searchOpen} onClick={() => { setSearchOpen((v) => !v); setAction(null); setSearch(""); }}>
            {searchOpen ? <Icon icon={Cancel01Icon} size={18} /> : <Icon icon={Search01Icon} size={18} />}
          </Button>
        </div>
      </div>

      <div className={styles.balanceArea}>
        <div className={styles.balanceLabel}>
          {point === null ? (acc.kind === "credit" ? "Lo que debes" : "Saldo disponible") : `Punto ${point + 1}`}{" "}
          <Button size="sm" variant="ghost" type="button" aria-label={hidden ? "Mostrar saldo" : "Ocultar saldo"} onClick={() => setHidden((v) => !v)}>
            {hidden ? <Icon icon={ViewOffIcon} size={16} /> : <Icon icon={ViewIcon} size={16} />}
          </Button>
        </div>
        <div className={styles.balance} aria-live="polite">
          {hidden ? <span className={styles.hiddenBalance} aria-label="Saldo oculto"><span aria-hidden="true">•••••••</span></span> : <AnimatedAmount value={point === null ? acc.balance : history[point]} currency={acc.currency} />}
        </div>
        <div className={styles.balanceMeta}>
          <span className={`v2-badge ${styles.changePill}`} data-tone={monthChange < 0 ? "red" : "green"}>
            {monthChange >= 0 ? <Icon icon={ArrowUpRight01Icon} size={16} /> : <Icon icon={ArrowDownLeft01Icon} size={16} />}
            {hidden ? "••••" : `${monthChange >= 0 ? "+" : "−"}${fmt(Math.abs(monthChange), acc.currency)}`}
            <span>este mes</span>
          </span>
          <span className={styles.currency}>{acc.currency}</span>
        </div>
        <div className={styles.chart} onPointerLeave={() => setPoint(null)}>
          <svg viewBox="0 0 560 120" preserveAspectRatio="none" aria-hidden="true">
            <path className={styles.chartGuide} d="M0 30H560 M0 70H560 M0 110H560" />
            <g key={`${acc.id}-${range}`}>
              <motion.polygon className={styles.chartArea} points={`0,120 ${chartPoints} 560,120`} initial={reduce ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: motionTokens.duration.standard, ease: motionTokens.ease.enter }} />
              <motion.polyline fill="none" stroke="var(--accent)" strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round" points={chartPoints} initial={reduce ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: motionTokens.duration.considered, ease: motionTokens.ease.enter }} />
            </g>
            {point !== null && <line x1={(point / (history.length - 1)) * 560} x2={(point / (history.length - 1)) * 560} y1="0" y2="120" stroke="var(--border-strong)" strokeDasharray="3 4" vectorEffect="non-scaling-stroke" />}
          </svg>
          {point !== null && <span className={styles.chartDot} style={{ left: `${(point / (history.length - 1)) * 100}%`, top: `${(chartY(history[point]) / 120) * 100}%` }} aria-hidden="true" />}
          <input className={styles.chartScrubber} type="range" min="0" max={history.length - 1} value={point ?? history.length - 1} aria-label="Historia del saldo" aria-valuetext={hidden ? "Saldo oculto" : fmt(history[point ?? history.length - 1], acc.currency)} onChange={(e) => setPoint(Number(e.target.value))} onBlur={() => setPoint(null)} onPointerMove={(e) => { if (e.pointerType === "mouse") { const b = e.currentTarget.getBoundingClientRect(); setPoint(Math.max(0, Math.min(history.length - 1, Math.round(((e.clientX - b.left) / b.width) * (history.length - 1))))); } }} />
        </div>
        <div className={styles.chartFoot}>
          <span>{range === "week" ? "Últimos 7 días" : range === "year" ? "Último año" : "Últimos 30 días"}</span>
          <SegmentedControl label="Periodo" value={range} onValueChange={(v) => { setRange(v); setPoint(null); }} options={[{ value: "week", label: "7D" }, { value: "month", label: "1M" }, { value: "year", label: "1A" }]} />
        </div>
      </div>

      <div className={styles.actions} style={{ gridTemplateColumns: "repeat(2, minmax(0, 1fr))" }}>
        {([["move", "Mover dinero", ArrowLeftRightIcon], ["pay", "Pagar tarjeta", CreditCardIcon]] as const).map(([k, label, glyph]) => (
          <Button key={k} size="sm" variant="secondary" type="button" aria-pressed={action === k} aria-controls={panelId} className={styles.actionButton} onClick={() => (action === k ? setAction(null) : openAction(k))}>
            <span className={styles.actionLabel}>
              <Icon icon={glyph} size={20} />
              {label}
            </span>
          </Button>
        ))}
      </div>

      <motion.div className={styles.detail} id={panelId} initial={false} animate={{ height: detailHeight ?? "auto" }} transition={reduce ? { duration: 0 } : motionTokens.spring.smooth}>
        <div ref={detailContent} className={styles.detailContent}>
          <AnimatePresence mode="popLayout" initial={false}>
            {action ? (
              <motion.div key={action} className={styles.actionPanel} initial={reduce ? false : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={reduce ? { opacity: 0 } : { opacity: 0, y: -4 }} transition={panelTransition}>
                <div className={styles.detailHeading}>
                  <div>
                    <h2>{action === "pay" ? "Pagar tarjeta" : "Mover dinero"}</h2>
                    <p>Desde {acc.name}. No cuenta como gasto ni como ingreso.</p>
                  </div>
                  <Button size="sm" variant="ghost" type="button" className={styles.iconButton} aria-label="Cerrar" onClick={() => setAction(null)}>
                    <Icon icon={Cancel01Icon} size={18} />
                  </Button>
                </div>
                <form className={styles.form} onSubmit={submit} noValidate>
                  <label>
                    {action === "pay" ? "Tarjeta" : "Hacia"}
                    <select value={target} onChange={(e) => { setTarget(e.target.value); setError(""); }}>
                      {others.length === 0 && <option value="">No hay {action === "pay" ? "tarjetas de crédito" : "otras cuentas"}</option>}
                      {others.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.name}
                          {a.last4 ? ` ··${a.last4}` : ""} ({a.currency})
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Monto en {acc.currency}
                    <input autoFocus value={amount} onChange={(e) => { setAmount(e.target.value); setError(""); }} inputMode="decimal" placeholder="0.00" aria-invalid={Boolean(error)} aria-describedby={error ? errorId : undefined} />
                  </label>
                  {crossCurrency && (
                    <label>
                      Llegó en {dest?.currency}
                      <input value={amountTo} onChange={(e) => setAmountTo(e.target.value)} inputMode="decimal" placeholder="0.00" />
                    </label>
                  )}
                  <label>
                    Nota
                    <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} placeholder="Opcional" />
                  </label>
                  {error && <p id={errorId} className={styles.error} role="alert">{error}</p>}
                  <Button type="submit" disabled={busy}>
                    {busy ? "Guardando…" : action === "pay" ? "Registrar pago" : "Mover"} <Icon icon={ArrowUpRight01Icon} size={16} />
                  </Button>
                </form>
              </motion.div>
            ) : (
              <motion.div key="activity" className={styles.activityPanel} initial={reduce ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={reduce ? { opacity: 0 } : { opacity: 0, y: -5 }} transition={panelTransition}>
                <div className={styles.detailHeading}>
                  <h2>{showAll ? "Toda la actividad" : "Actividad reciente"}</h2>
                  <Button size="sm" variant="ghost" type="button" className={styles.textButton} onClick={() => setShowAll((v) => !v)}>
                    {showAll ? "Ver menos" : "Ver todo"}
                    <Icon icon={ArrowRight01Icon} size={16} />
                  </Button>
                </div>
                <AnimatePresence initial={false}>
                  {searchOpen && (
                    <motion.div key="search" className={styles.searchReveal} initial={reduce ? { opacity: 0 } : { opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={reduce ? { opacity: 0 } : { opacity: 0, height: 0 }} transition={reduce ? { duration: 0 } : motionTokens.spring.smooth}>
                      <label className={styles.searchField}>
                        <Icon icon={Search01Icon} size={16} />
                        <input value={search} onChange={(e) => setSearch(e.target.value)} autoFocus placeholder="Buscar movimientos" aria-label="Buscar movimientos" />
                      </label>
                    </motion.div>
                  )}
                </AnimatePresence>
                <ul className={styles.entries}>
                  <AnimatePresence initial={false}>
                    {visible.map((e) => (
                      <motion.li key={e.id} layout={reduce ? false : "position"} initial={reduce ? false : { opacity: 0, height: 0 }} animate={{ opacity: 1, height: 60 }} exit={reduce ? { opacity: 0 } : { opacity: 0, height: 0 }} transition={reduce ? { duration: 0 } : motionTokens.spring.smooth}>
                        <span className={styles.entryIcon} data-flow={e.kind === "transfer" ? "transfer" : e.amount >= 0 ? "incoming" : "outgoing"} aria-hidden="true">
                          <Icon icon={e.kind === "transfer" ? ArrowLeftRightIcon : ReceiptTextIcon} size={18} />
                        </span>
                        <span className={styles.entryText}>
                          <strong>{e.title}</strong>
                          <small>{e.detail}</small>
                        </span>
                        <span className={styles.entryAmount}>
                          {e.amount >= 0 ? "+" : "−"}
                          {fmt(Math.abs(e.amount), acc.currency)}
                        </span>
                        {e.transferId && (
                          <Button size="sm" variant="ghost" type="button" className={styles.iconButton} aria-label={`Borrar el movimiento ${e.title}`} onClick={async () => { if (confirm("¿Borrar este movimiento entre cuentas?")) { await deleteTransfer(e.transferId!); router.refresh(); } }}>
                            <Icon icon={Delete02Icon} size={16} />
                          </Button>
                        )}
                      </motion.li>
                    ))}
                  </AnimatePresence>
                </ul>
                {visible.length === 0 && <p className={styles.empty}>{search ? "Nada coincide con la búsqueda." : "Sin movimientos todavía."}</p>}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </motion.div>
      <div className={styles.foot}>
        <span role="status" aria-live="polite">{feedback ? <><Icon icon={Tick02Icon} size={16} /> {feedback}</> : `${accounts.length} cuentas`}</span>
      </div>
    </section>
  );
}
