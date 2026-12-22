"use client";
import { useRouter } from "next/navigation";
import { GoalTracker } from "@/components/arc/blocks/goal-tracker/goal-tracker";
import type { GoalQuarter } from "@/components/arc/blocks/goal-tracker/goal-tracker-data";
import { checkInGoal } from "@/lib/actions/finance";

/** Metas con el Goal tracker de Arc: las de ingresos se llenan solas; las manuales se actualizan con «Anotar avance». */
export function GoalsBoard({ quarters }: { quarters: GoalQuarter[] }) {
  const router = useRouter();
  return (
    <GoalTracker
      title="Metas"
      quarters={quarters}
      autoPlay={false}
      onCheckIn={async (c) => {
        await checkInGoal({ id: c.keyResultId, value: c.value, note: c.note || undefined });
        router.refresh();
      }}
    />
  );
}
