"use client";
import { useState, useTransition } from "react";
import { Check, Loader2, Sparkles, X } from "lucide-react";
import { breakdownTask, createSubtasks, type Suggestion } from "@/lib/actions/planning";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { Task } from "@/db/schema";

const STATUS: Record<Task["status"], string> = { todo: "Por hacer", doing: "En curso", review: "En revisión", done: "Hecho" };

/** Subtareas de una tarea y su desglose con IA (se revisa antes de crear). Va dentro del formulario: botones type="button". */
export function Breakdown({ task, projectKey, subtasks, onOpenTask }: { task: Task; projectKey: string; subtasks: Task[]; onOpenTask: (id: string) => void }) {
  const [items, setItems] = useState<(Suggestion & { on: boolean })[] | null>(null);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [pending, start] = useTransition();
  const done = subtasks.filter((s) => s.status === "done").length;
  const hours = subtasks.reduce((n, s) => n + (s.estimateHours ?? 0), 0);

  const ask = () =>
    start(async () => {
      setError("");
      setNote("");
      const r = await breakdownTask(task.id);
      if (r.error) return setError(r.error);
      setItems(r.items!.map((i) => ({ ...i, on: true })));
      setNote(r.provider ? `Propuesta de ${r.provider === "claude" ? "Claude" : r.provider === "codex" ? "ChatGPT" : "Gemini"}. Revisa y ajusta antes de crear.` : "");
    });

  const save = () =>
    start(async () => {
      const chosen = (items ?? []).filter((i) => i.on && i.title.trim());
      if (!chosen.length) return setItems(null);
      const r = await createSubtasks(task.id, chosen.map((i) => ({ title: i.title, estimateHours: i.estimateHours, description: i.description })));
      if (r && "error" in r && r.error) return setError(r.error);
      setItems(null);
      setNote(`Se crearon ${chosen.length} subtareas.`);
    });

  return (
    <section className="grid gap-2 rounded-lg border border-border p-3">
      <div className="flex flex-wrap items-center gap-2">
        <p className="text-xs font-medium">Subtareas</p>
        {subtasks.length > 0 && (
          <span className="text-[11px] text-muted-foreground tabular-nums">
            {done}/{subtasks.length} hechas{hours ? ` · ${hours} h` : ""}
          </span>
        )}
        <Button type="button" size="sm" variant="outline" className="ml-auto" onClick={ask} disabled={pending}>
          {pending && !items ? <Loader2 className="animate-spin" /> : <Sparkles />} Desglosar con IA
        </Button>
      </div>
      {subtasks.length > 0 && (
        <div className="h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden>
          <div className="h-full rounded-full bg-success" style={{ width: `${(done / subtasks.length) * 100}%` }} />
        </div>
      )}
      {subtasks.length > 0 && (
        <ul className="grid gap-1">
          {subtasks.map((s) => (
            <li key={s.id}>
              <button type="button" onClick={() => onOpenTask(s.id)} className="flex w-full items-center gap-2 rounded-md px-1.5 py-1 text-left text-[13px] hover:bg-accent">
                <span className={cn("grid size-4 shrink-0 place-items-center rounded-full border", s.status === "done" ? "border-success bg-success text-white" : "border-border")}>{s.status === "done" && <Check className="size-3" />}</span>
                <span className="font-mono text-[11px] text-muted-foreground">
                  {projectKey}-{s.number}
                </span>
                <span className={cn("min-w-0 flex-1 truncate", s.status === "done" && "text-muted-foreground line-through")}>{s.title}</span>
                <span className="shrink-0 text-[11px] text-muted-foreground">{s.estimateHours ? `${s.estimateHours} h · ` : ""}{STATUS[s.status]}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {items && (
        <div className="grid gap-1.5 rounded-md bg-muted/40 p-2">
          {items.map((it, i) => (
            <div key={i} className={cn("flex items-center gap-2", !it.on && "opacity-50")}>
              <input type="checkbox" checked={it.on} onChange={(e) => setItems((l) => l!.map((x, j) => (j === i ? { ...x, on: e.target.checked } : x)))} className="size-4 shrink-0" aria-label={`Incluir ${it.title}`} />
              <input value={it.title} onChange={(e) => setItems((l) => l!.map((x, j) => (j === i ? { ...x, title: e.target.value } : x)))} className="h-8 min-w-0 flex-1 rounded-md border border-border bg-background px-2 text-[13px]" aria-label="Título de la subtarea" />
              <input
                value={it.estimateHours}
                inputMode="decimal"
                onChange={(e) => setItems((l) => l!.map((x, j) => (j === i ? { ...x, estimateHours: Number(e.target.value.replace(",", ".")) || 0 } : x)))}
                className="h-8 w-14 rounded-md border border-border bg-background px-2 text-right text-[13px] tabular-nums"
                aria-label="Horas"
              />
              <span className="text-[11px] text-muted-foreground">h</span>
            </div>
          ))}
          <div className="flex items-center gap-2 pt-1">
            <span className="text-[11px] text-muted-foreground tabular-nums">Total: {items.filter((i) => i.on).reduce((n, i) => n + (i.estimateHours || 0), 0)} h</span>
            <Button type="button" size="sm" variant="ghost" className="ml-auto" onClick={() => setItems(null)} disabled={pending}>
              <X /> Descartar
            </Button>
            <Button type="button" size="sm" onClick={save} disabled={pending}>
              {pending ? <Loader2 className="animate-spin" /> : <Check />} Crear {items.filter((i) => i.on).length} subtareas
            </Button>
          </div>
        </div>
      )}
      {(note || error) && <p className={cn("text-[11px]", error ? "text-destructive" : "text-muted-foreground")}>{error || note}</p>}
    </section>
  );
}
