"use client";

import { useCallback, useEffect, useEffectEvent, useId, useLayoutEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { AnimatePresence, motion, useInView, useReducedMotion } from "motion/react";
import { AlertCircleIcon, Tick02Icon, CircleDashedIcon, Globe02Icon, Loading03Icon, LockIcon, Cancel01Icon } from "@hugeicons/core-free-icons";
import { Icon } from "../../lib/icons";
import { Button } from "../../button/button";
import { CopyButton } from "../../copy-button/copy-button";
import { TextShimmer } from "../../text-shimmer/text-shimmer";
import { motionTokensV2 as motionTokens } from "../../lib/motion-tokens";
import { CloudflareMark, NorthwindMark } from "./domain-verify-marks";
import { DEFAULT_DOMAIN, buildRecords, isValidDomain, normalizeDomain, simulatedCertificate, simulatedRecords, simulatedVerify, wait } from "./domain-verify-sim";
import type { Certificate, DnsRecord, RecordCheck, VerifyContext, VerifyResult } from "./domain-verify-sim";
import styles from "./domain-verify.module.css";

export type { Certificate, DnsRecord, DnsRecordType, RecordCheck, VerifyContext, VerifyResult } from "./domain-verify-sim";

export type DomainVerifyPhase = "enter" | "adding" | "records" | "checking" | "invalid" | "verified";
type RowStatus = "pending" | "checking" | RecordCheck["status"];
interface RowState { status: RowStatus; check?: RecordCheck }

export interface DomainVerifyProvider {
  /** Shown as "DNS hosted at {name}". */
  name: string;
  /** A 14px mark. */
  mark?: ReactNode;
}

export interface DomainVerifyProps {
  /** Prefilled domain. Defaults to "app.acme.com". */
  defaultDomain?: string;
  /** Card title. */
  title?: string;
  /** One muted line under the title. */
  description?: string;
  /** Detected DNS host for the domain. Pass null to hide the line. Defaults to Cloudflare. */
  provider?: DomainVerifyProvider | null;
  /** Returns the records the customer must create. Defaults to a CNAME (or A on an apex), an ownership TXT and a CAA. */
  getRecords?: (domain: string, signal: AbortSignal) => Promise<DnsRecord[]>;
  /** One DNS check. Called repeatedly every `pollInterval` while any record is still missing; stops on all valid or any invalid. */
  verify?: (domain: string, records: DnsRecord[], context: VerifyContext) => Promise<VerifyResult>;
  /** Issues the SSL certificate once every record is valid. */
  issueCertificate?: (domain: string, signal: AbortSignal) => Promise<Certificate>;
  /** Milliseconds between checks. Defaults to 800 for the simulation and 5000 when `verify` is passed. */
  pollInterval?: number;
  /** Plays the flow by itself until someone interacts. Defaults to true when no handlers are passed. */
  autoPlay?: boolean;
  onPhaseChange?: (phase: DomainVerifyPhase) => void;
  onVerified?: (domain: string, certificate: Certificate) => void;
  onRemove?: (domain: string) => void;
  className?: string;
}

const ease = [...motionTokens.ease.standard] as [number, number, number, number];
const show = { duration: motionTokens.duration.fast, ease } as const;
const hide = { duration: motionTokens.duration.instant, ease } as const;
const resize = { ...motionTokens.spring.snappy } as const;
const instant = { duration: 0 } as const;

/** One crossfade per swap: the old content fades out fast, the new one fades in with a 2px rise. Both share one grid cell, so nothing reflows. */
function Swap({ id, children, className, reduced }: { id: string; children: ReactNode; className?: string; reduced: boolean }) {
  return <span className={[styles.swap, className].filter(Boolean).join(" ")}>
    <AnimatePresence initial={false}>
      <motion.span key={id} className={styles.swapItem} initial={reduced ? { opacity: 0 } : { opacity: 0, y: 2 }} animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: 0, transition: reduced ? instant : hide }} transition={reduced ? instant : show}>{children}</motion.span>
    </AnimatePresence>
  </span>;
}

function Spinner() {
  return <Icon icon={Loading03Icon} className={styles.spin} />;
}

const statusTone: Record<string, string> = {
  valid: "green", invalid: "red", checking: "blue", missing: "amber", pending: "amber",
};

const ROW_STATUS: Record<RowStatus, { label: string; icon: ReactNode }> = {
  pending: { label: "Sin revisar", icon: <Icon icon={CircleDashedIcon} /> },
  checking: { label: "Revisando", icon: <Spinner /> },
  valid: { label: "Correcto", icon: <Icon icon={Tick02Icon} /> },
  missing: { label: "No está", icon: <Icon icon={CircleDashedIcon} /> },
  invalid: { label: "Mal configurado", icon: <Icon icon={AlertCircleIcon} /> },
};

const DOMAIN_STATUS: Record<Exclude<DomainVerifyPhase, "enter">, { key: string; label: string; icon: ReactNode }> = {
  adding: { key: "pending", label: "Pendiente", icon: <Icon icon={CircleDashedIcon} /> },
  records: { key: "pending", label: "Pending", icon: <Icon icon={CircleDashedIcon} /> },
  checking: { key: "checking", label: "Revisando", icon: <Spinner /> },
  invalid: { key: "invalid", label: "Misconfigured", icon: <Icon icon={AlertCircleIcon} /> },
  verified: { key: "valid", label: "Verificado", icon: <Icon icon={Tick02Icon} /> },
};

const aborted = (error: unknown) => error instanceof DOMException && error.name === "AbortError";

/**
 * Custom domain setup: enter a domain, copy the DNS records, then a live checker polls resolvers, marks each record valid,
 * not found or misconfigured with a one line fix, and finishes with the SSL certificate issued. With no props it plays a
 * simulated flow (a Cloudflare proxied CNAME that gets fixed) and no DNS is queried.
 */
export function DomainVerify({
  defaultDomain = DEFAULT_DOMAIN,
  title = "Verificar DNS",
  description = "Comprueba que el dominio apunta donde debe y que tiene SSL.",
  provider = { name: "Cloudflare", mark: <CloudflareMark /> },
  getRecords,
  verify,
  issueCertificate,
  pollInterval,
  autoPlay,
  onPhaseChange,
  onVerified,
  onRemove,
  className,
}: DomainVerifyProps) {
  const reduced = useReducedMotion() ?? false;
  const simulated = !verify;
  const playing = !reduced && (autoPlay ?? (!getRecords && !verify && !issueCertificate));
  const interval = pollInterval ?? (verify ? 5000 : 800);
  const inputId = useId();
  const rootRef = useRef<HTMLElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const inView = useInView(rootRef, { margin: "64px" });

  const [phase, setPhase] = useState<DomainVerifyPhase>("enter");
  const [input, setInput] = useState(defaultDomain);
  const [inputError, setInputError] = useState(false);
  const [domain, setDomain] = useState(normalizeDomain(defaultDomain));
  const [records, setRecords] = useState<DnsRecord[]>(() => buildRecords(isValidDomain(normalizeDomain(defaultDomain)) ? normalizeDomain(defaultDomain) : DEFAULT_DOMAIN));
  const [rows, setRows] = useState<Record<string, RowState>>({});
  const [regions, setRegions] = useState<{ propagated: number; total: number } | null>(null);
  const [certificate, setCertificate] = useState<Certificate | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [announce, setAnnounce] = useState("");
  const [userTookOver, setUserTookOver] = useState(false);
  const runRef = useRef(0);
  const controllerRef = useRef<AbortController | null>(null);
  const focusInputRef = useRef(false);

  const go = useCallback((next: DomainVerifyPhase) => { setPhase(next); onPhaseChange?.(next); }, [onPhaseChange]);
  const note = useCallback((message: string) => setAnnounce(simulated ? `${message} Simulado, no se consultó el DNS.` : message), [simulated]);
  const fresh = () => { controllerRef.current?.abort(); const controller = new AbortController(); controllerRef.current = controller; return controller; };
  useEffect(() => () => controllerRef.current?.abort(), []);

  async function add() {
    const next = normalizeDomain(input);
    if (!isValidDomain(next)) { setInputError(true); note("Escribe un dominio válido, como app.ejemplo.com."); inputRef.current?.focus(); return; }
    const controller = fresh();
    setInputError(false); setFailure(null); setDomain(next); go("adding");
    try {
      const list = await (getRecords ?? simulatedRecords)(next, controller.signal);
      runRef.current = 0;
      setRecords(list); setRows(Object.fromEntries(list.map(record => [record.id, { status: "pending" }]))); setRegions(null); setCertificate(null);
      go("records"); note(`${next}: ${list.length} registros esperados. Pulsa Verificar.`);
    } catch (error) {
      if (aborted(error)) return;
      go("enter"); setFailure("No se pudo preparar el dominio. Inténtalo de nuevo."); note("No se pudo preparar el dominio.");
    }
  }

  async function check() {
    const controller = fresh();
    const run = runRef.current++;
    setFailure(null); go("checking"); note(`Revisando el DNS de ${domain}.`);
    setRows(current => Object.fromEntries(records.map(record => [record.id, current[record.id]?.status === "valid" ? current[record.id] : { ...current[record.id], status: "checking" }])));
    try {
      for (let attempt = 0; ; attempt++) {
        const result = await (verify ?? simulatedVerify)(domain, records, { signal: controller.signal, attempt, run });
        const byId = new Map(result.records.map(item => [item.id, item]));
        const done = records.every(record => byId.get(record.id)?.status === "valid");
        const broken = records.some(record => byId.get(record.id)?.status === "invalid");
        setRegions(result.regions);
        setRows(Object.fromEntries(records.map(record => {
          const item = byId.get(record.id);
          const status: RowStatus = !item ? "checking" : item.status === "missing" && !broken ? "checking" : item.status;
          return [record.id, { status, check: item }];
        })));
        if (broken) {
          const count = records.filter(record => byId.get(record.id)?.status === "invalid").length;
          go("invalid"); note(`${count === 1 ? "1 registro necesita" : `${count} registros necesitan`} corrección.`);
          return;
        }
        if (done) {
          go("verified"); note(`${domain} verificado. Revisando el certificado SSL.`);
          const issued = await (issueCertificate ?? simulatedCertificate)(domain, controller.signal);
          setCertificate(issued); note(`Certificado SSL de ${issued.issuer}. ${domain} está en línea.`);
          onVerified?.(domain, issued);
          return;
        }
        await wait(interval, controller.signal);
      }
    } catch (error) {
      if (aborted(error)) return;
      go("invalid"); setFailure("La revisión falló. Inténtalo de nuevo."); note("La revisión del DNS falló.");
    }
  }

  function reset(clear: boolean) {
    controllerRef.current?.abort();
    if (phase !== "enter") onRemove?.(domain);
    setRows({}); setRegions(null); setCertificate(null); setFailure(null); setInputError(false);
    setInput(clear ? "" : defaultDomain);
    focusInputRef.current = clear;
    go("enter");
  }

  useEffect(() => {
    if (phase === "enter" && focusInputRef.current) { focusInputRef.current = false; inputRef.current?.focus(); }
  }, [phase]);

  // The self-playing demo: add, verify, wait out the fix, check again, hold on verified, then start over. Pauses off screen.
  const autoStep = useEffectEvent((current: typeof phase) => {
    if (current === "enter") void add();
    else if (current === "records" || current === "invalid") void check();
    else reset(false);
  });
  useEffect(() => {
    if (!playing || userTookOver || !inView) return;
    const delay = phase === "enter" ? 1100 : phase === "records" ? 1300 : phase === "invalid" ? 2600 : phase === "verified" && certificate ? 3400 : 0;
    if (!delay) return;
    const timer = setTimeout(() => autoStep(phase), delay);
    return () => clearTimeout(timer);
  }, [playing, userTookOver, inView, phase, certificate]);
  const takeOver = () => { if (playing && !userTookOver) setUserTookOver(true); };

  // The card eases to its measured height, so a wrapping fix hint never snaps the layout.
  const innerRef = useRef<HTMLDivElement>(null);
  // `first` stays true for the first measurement, so the card does not animate from auto on mount.
  const [size, setSize] = useState<{ height: number; first: boolean } | null>(null);
  useLayoutEffect(() => {
    const node = innerRef.current;
    if (!node) return;
    const read = () => {
      const next = node.offsetHeight;
      setSize(prev => prev && !prev.first && prev.height === next ? prev : { height: next, first: prev === null });
    };
    read();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(read);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  const height = size?.height ?? null;
  const first = size?.first ?? true;

  const entering = phase === "enter" || phase === "adding";
  const total = regions?.total ?? 3;
  const propagated = regions?.propagated ?? 0;
  const invalidCount = records.filter(record => rows[record.id]?.status === "invalid").length;
  const footer = (() => {
    if (failure) return { key: "failure", primary: failure, secondary: phase === "enter" ? "Revisa el dominio e inténtalo de nuevo" : "No se cambió nada" };
    if (phase === "enter" && inputError) return { key: "error", primary: "Escribe un dominio válido", secondary: "Por ejemplo app.ejemplo.com" };
    if (entering) return { key: "enter", primary: "Escribe un dominio", secondary: "Un dominio o subdominio tuyo" };
    if (phase === "records") return { key: "records", primary: `${records.length} registros esperados${provider ? ` en ${provider.name}` : ""}`, secondary: "Los cambios pueden tardar unos minutos" };
    if (phase === "checking") return { key: "checking", primary: "Revisando el DNS", secondary: regions ? `Propagado en ${propagated} de ${total} servidores DNS` : `Consultando ${total} servidores DNS` };
    if (phase === "invalid") return { key: "invalid", primary: `${invalidCount === 1 ? "1 registro necesita" : `${invalidCount} registros necesitan`} corrección`, secondary: `Propagado en ${propagated} de ${total} servidores DNS` };
    return certificate ? { key: "live", primary: "Dominio verificado", secondary: `Correcto en ${total} de ${total} servidores DNS` } : { key: "issuing", primary: "Dominio verificado", secondary: "Revisando el certificado SSL" };
  })();
  const action = phase === "enter" || phase === "adding"
    ? { label: phase === "adding" ? "Preparando" : "Preparar", run: () => void add(), loading: phase === "adding", disabled: !input.trim(), variant: "primary" as const }
    : phase === "records" ? { label: "Verificar DNS", run: () => void check(), loading: false, disabled: false, variant: "primary" as const }
    : phase === "checking" ? { label: "Revisando", run: () => {}, loading: true, disabled: false, variant: "primary" as const }
    : phase === "invalid" ? { label: "Revisar de nuevo", run: () => void check(), loading: false, disabled: false, variant: "primary" as const }
    : { label: "Revisar de nuevo", run: () => void check(), loading: false, disabled: !certificate, variant: "secondary" as const };
  const domainStatus = entering ? null : DOMAIN_STATUS[phase];

  return <section ref={rootRef} className={[styles.root, className].filter(Boolean).join(" ")} aria-labelledby={`${inputId}-title`}
    onPointerDownCapture={takeOver} onKeyDownCapture={takeOver}>
    <motion.div className={styles.clip} initial={false} animate={height === null ? undefined : { height }} transition={reduced || first ? instant : resize}>
      <div ref={innerRef}>
        <div className={styles.body}>
          <header className={styles.header}>
            <h3 id={`${inputId}-title`} className={styles.title}>{title}</h3>
            <p className={styles.description}>{description}</p>
          </header>

          <div className={styles.domain} data-phase={phase} data-error={inputError || undefined}>
            <Icon icon={Globe02Icon} className={styles.globe} />
            <AnimatePresence initial={false}>
              {entering ? <motion.div key="field" className={styles.domainSlot} initial={reduced ? { opacity: 0 } : { opacity: 0, y: 2 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, transition: reduced ? instant : hide }} transition={reduced ? instant : show}>
                <label htmlFor={inputId} className={styles.srOnly}>Dominio</label>
                <input ref={inputRef} id={inputId} className={styles.input} value={input} placeholder="app.ejemplo.com" inputMode="url" autoComplete="off" autoCapitalize="off" spellCheck={false}
                  disabled={phase === "adding"} aria-invalid={inputError || undefined} aria-describedby={`${inputId}-status`}
                  onChange={event => { setInput(event.target.value); if (inputError) setInputError(false); }}
                  onKeyDown={event => { if (event.key === "Enter") { event.preventDefault(); void add(); } }} />
              </motion.div> : <motion.div key="domain" className={styles.domainSlot} initial={reduced ? { opacity: 0 } : { opacity: 0, y: 2 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, transition: reduced ? instant : hide }} transition={reduced ? instant : show}>
                <span className={styles.domainText}>
                  <span className={styles.domainName} title={domain}>{domain}</span>
                  <Swap id={phase === "verified" ? certificate ? "ssl" : "issuing" : "dns"} className={styles.domainMeta} reduced={reduced}>
                    {phase === "verified" ? certificate
                      ? <span className={styles.metaLine}><Icon icon={LockIcon} size={14} className={styles.metaIcon} /><span className={styles.ellipsis}>SSL de {certificate.issuer}<span className={styles.wide}>, vence {certificate.renews}</span></span></span>
                      : <span className={styles.metaLine}><Icon icon={LockIcon} size={14} className={styles.metaIcon} /><TextShimmer className={styles.ellipsis}>Revisando SSL</TextShimmer></span>
                      : provider ? <span className={styles.metaLine}><span className={styles.metaIcon}>{provider.mark}</span><span className={styles.ellipsis}>DNS <span className={styles.wide}>gestionado </span>en {provider.name}</span></span>
                      : <span className={styles.ellipsis}>Esperando los registros DNS</span>}
                  </Swap>
                </span>
                <Swap id={domainStatus?.key ?? "none"} className={styles.status} reduced={reduced}>
                  {domainStatus && <span className={`v2-badge ${styles.statusInner}`} data-tone={statusTone[domainStatus.key]}>{domainStatus.icon}<span>{domainStatus.label}</span></span>}
                </Swap>
                <Button variant="ghost" size="sm" className={styles.remove} aria-label={`Quitar ${domain}`} onClick={() => reset(false)}><Icon icon={Cancel01Icon} /></Button>
              </motion.div>}
            </AnimatePresence>
          </div>

          <div className={styles.table} data-empty={entering || undefined}>
            <div className={styles.head} aria-hidden="true"><span>Tipo</span><span>Nombre</span><span>Valor</span><span className={styles.headStatus}>Estado</span></div>
            <ul className={styles.rows} aria-label="Registros DNS" inert={entering || undefined}>
              {records.map((record, index) => {
                const state = rows[record.id] ?? { status: "pending" as const };
                const meta = state.status === "invalid" && state.check
                  ? { key: `invalid-${state.check.found}`, node: <>{state.check.found && <>Hay <code className={styles.found}>{state.check.found}</code>. </>}{state.check.fix}</> }
                  : { key: state.check?.detail ?? `purpose-${state.status === "valid" ? "valid" : ""}`, node: state.check?.detail ?? (!getRecords && record.id === "route"
                    ? <>Routes traffic to <span className={styles.inlineMark}><NorthwindMark /></span>Northwind</>
                    : record.purpose ?? "") };
                return <motion.li key={record.id} className={styles.row} data-status={state.status}
                  initial={false} animate={{ opacity: entering ? 0 : 1 }} transition={reduced ? instant : { duration: motionTokens.duration.fast, ease, delay: entering ? 0 : index * .04 }}>
                  <span className={styles.type}>{record.type}</span>
                  <span className={styles.name} title={record.name}>{record.name}</span>
                  <span className={styles.value}><span className={styles.valueText} title={record.value}>{record.value}</span>
                    <CopyButton value={record.value} iconOnly variant="plain" label={`Copiar valor ${record.type}`} className={styles.copy} />
                  </span>
                  <Swap id={state.status} className={styles.status} reduced={reduced}>
                    <span className={`v2-badge ${styles.statusInner}`} data-tone={state.status === "pending" ? "neutral" : statusTone[state.status]}>{ROW_STATUS[state.status].icon}<span>{ROW_STATUS[state.status].label}</span></span>
                  </Swap>
                  <Swap id={meta.key} className={styles.meta} reduced={reduced}><span className={state.status === "invalid" ? styles.hint : styles.ellipsis}>{meta.node}</span></Swap>
                </motion.li>;
              })}
            </ul>
            <AnimatePresence initial={false}>
              {entering && <motion.p key="empty" className={styles.empty} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: reduced ? instant : hide }} transition={reduced ? instant : show}>
                Los registros DNS aparecen aquí al preparar el dominio
              </motion.p>}
            </AnimatePresence>
          </div>
        </div>

        <footer className={styles.footer}>
          <div className={styles.footerText} id={`${inputId}-status`}>
            <Swap id={footer.key + footer.primary} className={styles.footerPrimary} reduced={reduced}>
              {phase === "checking" && !failure ? <TextShimmer className={styles.ellipsis}>{footer.primary}</TextShimmer> : <span className={styles.ellipsis} data-tone={footer.key === "error" || footer.key === "failure" ? "danger" : undefined}>{footer.primary}</span>}
            </Swap>
            <Swap id={footer.secondary} className={styles.footerSecondary} reduced={reduced}><span className={styles.ellipsis}>{footer.secondary}</span></Swap>
          </div>
          <Button variant={action.variant} size="sm" loading={action.loading} disabled={action.disabled} onClick={action.run} className={styles.action}>{action.label}</Button>
        </footer>
      </div>
    </motion.div>
    <span className={styles.srOnly} role="status" aria-live="polite">{announce}</span>
  </section>;
}

export default DomainVerify;
