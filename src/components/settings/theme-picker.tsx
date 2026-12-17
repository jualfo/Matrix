"use client";
import { useTransition } from "react";
import { Moon, Sun } from "lucide-react";
import { setTheme } from "@/lib/actions/settings";
import { cn } from "@/lib/utils";

export function ThemePicker({ current }: { current: "dark" | "light" }) {
  const [pending, start] = useTransition();
  const opts = [
    { id: "dark" as const, label: "Oscuro", icon: Moon },
    { id: "light" as const, label: "Claro", icon: Sun },
  ];
  return (
    <div className="grid max-w-md grid-cols-2 gap-3">
      {opts.map((o) => (
        <button
          key={o.id}
          disabled={pending}
          onClick={() =>
            start(async () => {
              document.documentElement.classList.toggle("dark", o.id === "dark");
              await setTheme(o.id);
            })
          }
          className={cn(
            "grid gap-3 rounded-xl border border-border p-3 text-left transition-colors hover:bg-accent/40",
            current === o.id && "ring-2 ring-foreground",
          )}
        >
          <div className={cn("h-16 rounded-md border border-border", o.id === "dark" ? "bg-neutral-900" : "bg-neutral-100")} />
          <span className="flex items-center gap-2 text-sm">
            <o.icon className="size-4" /> {o.label}
          </span>
        </button>
      ))}
    </div>
  );
}
