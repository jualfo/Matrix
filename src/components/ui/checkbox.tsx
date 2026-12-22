"use client";
import * as React from "react";
import { Checkbox as ArcCheckbox } from "@/components/arc/checkbox/checkbox";

type Props = {
  name?: string;
  value?: string;
  checked?: boolean;
  defaultChecked?: boolean;
  disabled?: boolean;
  required?: boolean;
  /** Como el checkbox nativo: event.target.checked. */
  onChange?: (event: { target: { checked: boolean } }) => void;
  className?: string;
  "aria-label"?: string;
  /** Texto de la casilla (se muestra con la tipografía de Arc). */
  children?: React.ReactNode;
};

/** Casilla: el Checkbox de Arc. Con `name` envía su valor en el formulario como la casilla nativa. */
export function Checkbox({ name, value, checked, defaultChecked, disabled, required, onChange, className, children, ...rest }: Props) {
  const label = typeof children === "string" ? children.trim() : undefined;
  const box = (
    <ArcCheckbox
      name={name}
      value={value ?? "on"}
      checked={checked}
      defaultChecked={defaultChecked}
      disabled={disabled}
      required={required}
      onCheckedChange={(v) => onChange?.({ target: { checked: v === true } })}
      label={label}
      aria-label={rest["aria-label"]}
      className={className}
    />
  );
  if (label || !children) return box;
  return (
    <span className="inline-flex min-w-0 items-start gap-[var(--space-2)]">
      {box}
      <span className="min-w-0 text-[length:var(--text-sm)] leading-[var(--leading-body)]">{children}</span>
    </span>
  );
}
