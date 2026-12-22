"use client";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import SegmentedControl from "@/components/arc/segmented-control/segmented-control";

/** Negocio / Casa / Todo para las cifras del Inicio (se recuerda en la URL). */
export function ScopeSwitch({ value }: { value: "negocio" | "casa" | "todo" }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <div className={pending ? "opacity-70 transition-opacity" : "transition-opacity"}>
      <SegmentedControl
        label="Qué dinero ver"
        value={value}
        onValueChange={(v) => start(() => router.replace(v === "todo" ? "/" : `/?vista=${v}`, { scroll: false }))}
        options={[
          { value: "negocio", label: "Negocio" },
          { value: "casa", label: "Casa" },
          { value: "todo", label: "Todo" },
        ]}
      />
    </div>
  );
}
