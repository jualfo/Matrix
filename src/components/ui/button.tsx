"use client";
import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { motion, useReducedMotion } from "motion/react";
import { Button as ArcButton, type ButtonVariant } from "@/components/arc/button/button";
import arc from "@/components/arc/button/button.module.css";
import { motionTokensV2 as motionTokens } from "@/components/arc/lib/motion-tokens";
import { cn } from "@/lib/utils";

/**
 * El botón de Matrix es el Button de Arc. Se conservan los nombres de antes (default, outline, destructive, icon…)
 * para no tocar cada pantalla: aquí se traducen a las variantes y tamaños de Arc.
 */
type LegacyVariant = "default" | "primary" | "secondary" | "outline" | "ghost" | "destructive" | "danger" | "link";
type LegacySize = "default" | "sm" | "lg" | "icon" | "icon-sm";

const VARIANT: Record<LegacyVariant, ButtonVariant> = {
  default: "primary",
  primary: "primary",
  secondary: "secondary",
  outline: "secondary",
  ghost: "ghost",
  destructive: "danger",
  danger: "danger",
  link: "ghost",
};

function arcProps(variant: LegacyVariant | null | undefined, size: LegacySize | null | undefined) {
  const v = VARIANT[variant ?? "default"] ?? "primary";
  const s = size === "sm" || size === "icon-sm" ? "sm" : size === "lg" ? "lg" : "md";
  const iconOnly = size === "icon" || size === "icon-sm";
  return { v, s, iconOnly } as const;
}

/** Clases del botón de Arc, para enlaces y otros elementos que se ven como botón (asChild). */
export function buttonVariants({ variant, size, className }: { variant?: LegacyVariant | null; size?: LegacySize | null; className?: string } = {}) {
  const { v, s, iconOnly } = arcProps(variant, size);
  return cn(arc.button, arc[v], arc[s], iconOnly && arc.iconOnly, variant === "link" && "underline-offset-4 hover:underline", "[&_svg]:size-4 [&_svg]:shrink-0", className);
}

type Props = Omit<React.ComponentProps<"button">, "onDrag" | "onDragEnd" | "onDragStart" | "onAnimationStart"> & {
  variant?: LegacyVariant | null;
  size?: LegacySize | null;
  asChild?: boolean;
  loading?: boolean;
};

const MotionSlot = motion.create(Slot);

export function Button({ className, variant, size, asChild = false, loading, children, ...props }: Props) {
  const reduce = useReducedMotion() ?? false;
  const { v, s, iconOnly } = arcProps(variant, size);
  if (asChild) {
    // Un enlace con aspecto de botón: mismas clases y la misma pulsación (spring «snappy») que el Button de Arc.
    return (
      <MotionSlot
        className={buttonVariants({ variant, size, className })}
        whileTap={reduce ? undefined : { scale: iconOnly ? 0.96 : 0.97, transition: { duration: motionTokens.duration.instant } }}
        transition={motionTokens.spring.snappy}
        {...(props as React.ComponentProps<typeof MotionSlot>)}
      >
        {children}
      </MotionSlot>
    );
  }
  return (
    <ArcButton
      variant={v}
      size={s}
      iconOnly={iconOnly}
      loading={loading}
      className={cn(variant === "link" && "underline-offset-4 hover:underline", "[&_svg]:size-4 [&_svg]:shrink-0", className)}
      {...props}
    >
      {children}
    </ArcButton>
  );
}
