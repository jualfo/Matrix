"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { motion, useReducedMotion } from "motion/react";
import { Alert02Icon, Clock01Icon, RefreshIcon } from "@hugeicons/core-free-icons";
import { Icon } from "@/components/arc/lib/icons";
import { Button } from "@/components/arc/button/button";
import { AnimatedCounter } from "@/components/arc/animated-counter/animated-counter";
import { motionTokensV2 as motionTokens } from "@/components/arc/lib/motion-tokens";
import { AnthropicMark, GeminiColorMark, OpenaiMark } from "@/components/arc/provider-status/provider-status-marks";
import styles from "@/components/arc/blocks/usage-billing/usage-billing.module.css";

type Window = { label: string; usedPercent: number; resetsAt: string | null };
export type UsageProvider = {
  provider: "claude" | "codex" | "gemini";
  label: string;
  plan: string | null;
  account: string | null;
  windows: Window[];
  error?: string;
  note?: string;
  month: { msgs: number; input: number; output: number; cost: number; errors: number };
  today: number;
};

const MARK = { claude: AnthropicMark, codex: OpenaiMark, gemini: GeminiColorMark } as const;
const tz = "America/Santo_Domingo";

function left(iso: string | null, now: number) {
  if (!iso) return null;
  const ms = Date.parse(iso) - now;
  if (ms <= 0) return "se reinicia ya";
  const d = Math.floor(ms / 86_400_000), h = Math.floor((ms % 86_400_000) / 3_600_000), m = Math.floor((ms % 3_600_000) / 60_000);
  return d ? `en ${d} d ${h} h` : h ? `en ${h} h ${m} min` : `en ${m} min`;
}
const at = (iso: string) => new Date(iso).toLocaleString("es-DO", { timeZone: tz, weekday: "short", hour: "numeric", minute: "2-digit" });

/** Uso de tus planes de IA (Arc usage-billing): ventanas de 5 h y semanales con su reinicio en vivo, por IA y con su logo. */
export function AiUsageBoard({ providers, checkedAt }: { providers: UsageProvider[]; checkedAt: string }) {
  const reduce = useReducedMotion();
  const router = useRouter();
  const [now, setNow] = useState(() => Date.now());
  const [refreshing, setRefreshing] = useState(false);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);
  // Cuando una ventana se reinicia, se pide el dato nuevo.
  useEffect(() => {
    const next = providers.flatMap((p) => p.windows.map((w) => (w.resetsAt ? Date.parse(w.resetsAt) : Infinity))).filter((t) => t > Date.now()).sort((a, b) => a - b)[0];
    if (!next || next - Date.now() > 6 * 3600_000) return;
    const t = setTimeout(() => router.refresh(), next - Date.now() + 5_000);
    return () => clearTimeout(t);
  }, [providers, router]);
  const spring = reduce ? { duration: 0 } : motionTokens.spring.smooth;
  const total = providers.reduce((s, p) => s + p.month.msgs, 0);

  return (
    <div className={styles.root}>
      <header className={styles.header}>
        <div>
          <h2>Uso de tus planes de IA</h2>
          <p>
            Comprobado {new Date(checkedAt).toLocaleTimeString("es-DO", { timeZone: tz, hour: "numeric", minute: "2-digit" })} · {total.toLocaleString("es-DO")} {total === 1 ? "respuesta" : "respuestas"} en 30 días
          </p>
        </div>
        <Button
          size="sm"
          variant="secondary"
          type="button"
          loading={refreshing}
          onClick={() => {
            setRefreshing(true);
            router.push("/ia/uso?refrescar=1");
            setTimeout(() => setRefreshing(false), 2500);
          }}
        >
          <Icon icon={RefreshIcon} size={16} /> Actualizar
        </Button>
      </header>
      <div className={styles.grid} style={{ gridTemplateColumns: "repeat(auto-fit, minmax(17rem, 1fr))" }}>
        {providers.map((p) => {
          const Mark = MARK[p.provider];
          const worst = Math.max(0, ...p.windows.map((w) => w.usedPercent));
          return (
            <section key={p.provider} className={styles.panel} aria-labelledby={`uso-${p.provider}`} style={{ gridColumn: "auto" }}>
              <div className={styles.planNow}>
                <h3 id={`uso-${p.provider}`} className="flex items-center gap-2">
                  <span className="grid size-7 place-items-center rounded-lg bg-muted">
                    <Mark width={16} height={16} />
                  </span>
                  {p.label}
                  {p.plan && <span className="v2-badge" data-tone={worst >= 90 ? "red" : worst >= 70 ? "amber" : "green"}>{p.plan}</span>}
                </h3>
                {p.account && <p className={styles.muted}>{p.account}</p>}
              </div>
              {p.windows.length > 0 ? (
                <ul className={styles.meterList}>
                  {p.windows.map((w) => {
                    const tone = w.usedPercent >= 90 ? "critical" : w.usedPercent >= 70 ? "warning" : "ok";
                    const when = left(w.resetsAt, now);
                    return (
                      <li key={w.label} className={styles.meter} data-tone={tone}>
                        <div className={styles.meterHead}>
                          <span className={styles.meterName}>
                            {tone !== "ok" ? <Icon icon={Alert02Icon} size={14} /> : <Icon icon={Clock01Icon} size={16} className={styles.meterIcon} />}
                            {w.label}
                          </span>
                          <span className={styles.meterValue}>
                            <strong>{Math.round(w.usedPercent)}%</strong> usado
                          </span>
                        </div>
                        <div className={styles.track} role="meter" aria-label={`${p.label}, ${w.label}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(w.usedPercent)}>
                          <motion.span className={styles.used} initial={reduce ? false : { scaleX: 0 }} animate={{ scaleX: Math.min(1, w.usedPercent / 100) }} transition={spring} />
                        </div>
                        <div className={styles.meterFoot}>
                          <span className={styles.meterNote}>{when ? `Se reinicia ${when}` : "Sin hora de reinicio"}</span>
                          <span>{w.resetsAt ? at(w.resetsAt) : ""}</span>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className={styles.muted} style={{ fontSize: 12 }}>
                  {p.error ?? p.note ?? "Sin datos del plan."}
                  {p.provider === "gemini" && ` Hoy: ${p.today} respuestas desde Matrix; Google reinicia la cuota diaria a medianoche (hora del Pacífico).`}
                </p>
              )}
              {p.windows.length > 0 && p.error && <p className={styles.muted}>{p.error}</p>}
              <dl className="mt-3 grid grid-cols-3 gap-2 border-t border-border pt-3 text-xs">
                <div>
                  <dt className="text-muted-foreground">30 días</dt>
                  <dd className="text-base font-semibold tabular-nums">
                    <AnimatedCounter value={p.month.msgs} />
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Hoy</dt>
                  <dd className="text-base font-semibold tabular-nums">{p.today}</dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Equivale</dt>
                  <dd className="text-base font-semibold tabular-nums">{p.month.cost ? `US$${p.month.cost.toFixed(2)}` : "—"}</dd>
                </div>
              </dl>
            </section>
          );
        })}
      </div>
    </div>
  );
}
