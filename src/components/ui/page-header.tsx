"use client";
import { motion, useReducedMotion } from "motion/react";
import { motionTokensV2 as motionTokens } from "@/components/arc/lib/motion-tokens";

/** Encabezado de página con la tipografía de Arc; entra con la curva de entrada y la duración estándar de Arc. */
export function PageHeader({ title, description, actions }: { title: string; description?: string; actions?: React.ReactNode }) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      className="flex flex-wrap items-end justify-between gap-[var(--space-3)] pb-[var(--space-5)]"
      initial={reduce ? false : { opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: motionTokens.duration.standard, ease: [...motionTokens.ease.enter] }}
    >
      <div className="grid min-w-0 gap-[var(--space-1)] wrap-anywhere">
        <h1 className="m-0 text-[length:var(--text-xl)] font-semibold leading-[var(--leading-display)] tracking-[var(--tracking-display)]">{title}</h1>
        {description && <p className="m-0 text-[length:var(--text-sm)] leading-[var(--leading-body)] text-[color:var(--text-secondary)]">{description}</p>}
      </div>
      {actions && <div className="flex min-w-0 flex-wrap items-center gap-[var(--space-2)]">{actions}</div>}
    </motion.div>
  );
}
