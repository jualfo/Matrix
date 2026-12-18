"use client";
import { FormError } from "@/components/ui/form-error";
import { HoldToConfirm } from "@/components/arc/hold-to-confirm/hold-to-confirm";
import { AnimatedCounter } from "@/components/arc/animated-counter/animated-counter";
import { useActionState, useMemo, useOptimistic, useState, useTransition } from "react";
import { CalendarDays, Clock, CornerDownRight, Flag, Plus, Search } from "lucide-react";
import { Breakdown } from "./breakdown";
import { createTask, deleteTask, moveTask, updateTask } from "@/lib/actions/projects";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit";
import { Button } from "@/components/ui/button";
import { cn, formatDate, positionBetween } from "@/lib/utils";
import type { Task, TaskPriority, TaskStatus } from "@/db/schema";
import type { ActionState } from "@/lib/actions/result";

const COLUMNS: { id: TaskStatus; label: string }[] = [
  { id: "todo", label: "Por hacer" },
  { id: "doing", label: "En curso" },
  { id: "review", label: "En revisión" },
  { id: "done", label: "Hecho" },
];

const PRIORITY: Record<TaskPriority, { label: string; className: string }> = {
  low: { label: "Baja", className: "text-muted-foreground" },
  medium: { label: "Media", className: "text-sky-500" },
  high: { label: "Alta", className: "text-warning" },
  urgent: { label: "Urgente", className: "text-destructive" },
};

type Move = { id: string; status: TaskStatus; position: number };

export function KanbanBoard({
  project,
  tasks,
  openTaskId,
}: {
  project: { id: string; key: string; color: string };
  tasks: Task[];
  openTaskId?: string;
}) {
  const [optimistic, applyMove] = useOptimistic(tasks, (state: Task[], m: Move) =>
    state.map((t) => (t.id === m.id ? { ...t, status: m.status, position: m.position } : t)),
  );
  const [, startTransition] = useTransition();
  const [dragId, setDragId] = useState<string | null>(null);
  const [overCol, setOverCol] = useState<TaskStatus | null>(null);
  const [editing, setEditing] = useState<Task | null>(() => (openTaskId ? (tasks.find((x) => x.id === openTaskId) ?? null) : null));
  const [creating, setCreating] = useState<TaskStatus | null>(null);
  const [query, setQuery] = useState("");
  const progress = useMemo(() => {
    const counts = new Map<string, { done: number; total: number }>();
    for (const t of optimistic) if (t.parentId) {
      const value = counts.get(t.parentId) ?? { done: 0, total: 0 };
      value.total++;
      if (t.status === "done") value.done++;
      counts.set(t.parentId, value);
    }
    return counts;
  }, [optimistic]);
  const numberOf = useMemo(() => new Map(tasks.map((t) => [t.id, t.number])), [tasks]);

  const byColumn = useMemo(() => {
    const q = query.trim().toLowerCase();
    const map: Record<TaskStatus, Task[]> = { todo: [], doing: [], review: [], done: [] };
    for (const t of optimistic) {
      if (q && !`${project.key}-${t.number} ${t.title} ${t.labels.join(" ")}`.toLowerCase().includes(q)) continue;
      map[t.status].push(t);
    }
    for (const k of Object.keys(map) as TaskStatus[]) map[k].sort((a, b) => a.position - b.position);
    return map;
  }, [optimistic, query, project.key]);

  function drop(status: TaskStatus, beforeTaskId: string | null) {
    const id = dragId;
    setDragId(null);
    setOverCol(null);
    if (!id || beforeTaskId === id) return;
    const col = byColumn[status].filter((t) => t.id !== id);
    const idx = beforeTaskId ? col.findIndex((t) => t.id === beforeTaskId) : col.length;
    const before = idx > 0 ? col[idx - 1] : null;
    const after = idx >= 0 && idx < col.length ? col[idx] : null;
    const position = positionBetween(before?.position ?? null, after?.position ?? null);
    startTransition(async () => {
      applyMove({ id, status, position });
      await moveTask({ id, status, beforeId: before?.id ?? null, afterId: after?.id ?? null });
    });
  }

  return (
    <div className="grid gap-4">
      <div className="flex items-center gap-2">
        <div className="relative min-w-0 max-w-xs flex-1">
          <Search className="absolute left-2.5 top-2.5 size-4 text-muted-foreground" />
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Filtrar tareas…" className="pl-8" />
        </div>
        <Button className="ml-auto" onClick={() => setCreating("todo")}>
          <Plus /> Nueva tarea
        </Button>
      </div>

      <div className="grid gap-3 overflow-x-auto pb-2 md:grid-cols-[repeat(4,minmax(240px,1fr))]">
        {COLUMNS.map((col) => (
          <section
            key={col.id}
            onDragOver={(e) => {
              e.preventDefault();
              setOverCol(col.id);
            }}
            onDragLeave={() => setOverCol((c) => (c === col.id ? null : c))}
            onDrop={(e) => {
              e.preventDefault();
              drop(col.id, null);
            }}
            className={cn(
              "flex min-h-28 min-w-0 md:min-h-[50vh] md:min-w-[240px] flex-col gap-2 rounded-xl border border-border bg-muted/30 p-2 transition-colors",
              overCol === col.id && "border-ring bg-muted/60",
            )}
          >
            <header className="flex items-center gap-2 px-1.5 py-1">
              <span className="text-xs font-medium">{col.label}</span>
              <span className="rounded-full bg-muted px-1.5 text-[11px] tabular-nums text-muted-foreground"><AnimatedCounter value={byColumn[col.id].length} /></span>
              <button
                onClick={() => setCreating(col.id)}
                className="ml-auto rounded p-0.5 text-muted-foreground hover:bg-accent hover:text-foreground"
                aria-label={`Añadir tarea en ${col.label}`}
              >
                <Plus className="size-3.5" />
              </button>
            </header>
            {byColumn[col.id].map((t) => (
              <article
                key={t.id}
                draggable
                onDragStart={(e) => {
                  setDragId(t.id);
                  e.dataTransfer.effectAllowed = "move";
                }}
                onDragEnd={() => setDragId(null)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  drop(col.id, t.id);
                }}
                role="button"
                tabIndex={0}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    setEditing(t);
                  }
                }}
                onClick={() => setEditing(t)}
                className={cn(
                  "cursor-grab rounded-lg border border-border bg-card p-3 shadow-sm transition focus-visible:ring-2 focus-visible:ring-ring hover:shadow-md motion-safe:hover:-translate-y-0.5 hover:border-ring/50 active:cursor-grabbing",
                  dragId === t.id && "opacity-40",
                )}
              >
                <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
                  <span className="font-mono">
                    {project.key}-{t.number}
                  </span>
                  {t.parentId && numberOf.get(t.parentId) && (
                    <span className="flex items-center gap-0.5 font-mono" title="Subtarea">
                      <CornerDownRight className="size-3" />
                      {project.key}-{numberOf.get(t.parentId)}
                    </span>
                  )}
                  {t.estimateHours ? (
                    <span className="flex items-center gap-0.5 tabular-nums" title="Estimación">
                      <Clock className="size-3" />
                      {t.estimateHours} h
                    </span>
                  ) : null}
                  <Flag className={cn("ml-auto size-3", PRIORITY[t.priority].className)} aria-label={`Prioridad ${PRIORITY[t.priority].label}`} />
                </div>
                <p className={cn("mt-1 text-[13px] leading-snug", t.status === "done" && "text-muted-foreground line-through")}>{t.title}</p>
                {progress.has(t.id) && <div className="mt-2 grid gap-1 text-xs text-muted-foreground">
                  <span>Subtareas · {progress.get(t.id)!.done}/{progress.get(t.id)!.total}</span>
                  <progress aria-label="Subtareas completadas" className="h-1.5 w-full accent-brand" value={progress.get(t.id)!.done} max={progress.get(t.id)!.total} />
                </div>}
                {(t.dueDate || t.labels.length > 0) && (
                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    {t.labels.map((l) => (
                      <span key={l} className="rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">
                        {l}
                      </span>
                    ))}
                    {t.dueDate && (
                      <span
                        className={cn(
                          "ml-auto flex items-center gap-1 text-[10px] text-muted-foreground",
                          t.status !== "done" && t.dueDate < new Date().toISOString().slice(0, 10) && "text-destructive",
                        )}
                      >
                        <CalendarDays className="size-3" /> {formatDate(t.dueDate)}
                      </span>
                    )}
                  </div>
                )}
              </article>
            ))}
          </section>
        ))}
      </div>

      <TaskDialog
        key={editing?.id ?? creating ?? "closed"}
        open={!!editing || !!creating}
        onClose={() => {
          setEditing(null);
          setCreating(null);
        }}
        projectId={project.id}
        projectKey={project.key}
        task={editing}
        defaultStatus={creating ?? "todo"}
        subtasks={editing ? tasks.filter((x) => x.parentId === editing.id) : []}
        onOpenTask={(id) => setEditing(tasks.find((x) => x.id === id) ?? null)}
      />
    </div>
  );
}

function TaskDialog({
  open,
  onClose,
  projectId,
  projectKey,
  task,
  defaultStatus,
  subtasks,
  onOpenTask,
}: {
  open: boolean;
  onClose: () => void;
  projectId: string;
  projectKey: string;
  task: Task | null;
  defaultStatus: TaskStatus;
  subtasks: Task[];
  onOpenTask: (id: string) => void;
}) {
  const [state, action] = useActionState(async (prev: ActionState, fd: FormData) => {
    const r = await (task ? updateTask : createTask)(prev, fd);
    if (r?.ok) onClose();
    return r;
  }, undefined);

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent title={task ? `${projectKey}-${task.number}` : "Nueva tarea"} className="max-w-xl">
        <form action={action} className="grid gap-4">
          <input type="hidden" name="projectId" value={projectId} />
          {task && <input type="hidden" name="id" value={task.id} />}
          <Field label="Título">
            <Input name="title" defaultValue={task?.title} required autoFocus />
          </Field>
          <Field label="Descripción">
            <Textarea name="description" defaultValue={task?.description ?? ""} rows={4} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Estado">
              <Select name="status" defaultValue={task?.status ?? defaultStatus}>
                {COLUMNS.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Prioridad">
              <Select name="priority" defaultValue={task?.priority ?? "medium"}>
                {Object.entries(PRIORITY).map(([v, p]) => (
                  <option key={v} value={v}>
                    {p.label}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Inicio">
              <Input type="date" name="startDate" defaultValue={task?.startDate ?? ""} />
            </Field>
            <Field label="Fecha límite">
              <Input type="date" name="dueDate" defaultValue={task?.dueDate ?? ""} />
            </Field>
            <Field label="Estimación (horas)">
              <Input name="estimateHours" inputMode="decimal" defaultValue={task?.estimateHours ?? ""} placeholder="p. ej. 3" />
            </Field>
          </div>
          <Field label="Etiquetas" hint="Separadas por comas">
            <Input name="labels" defaultValue={task?.labels.join(", ")} placeholder="diseño, backend" />
          </Field>
          {task && <Breakdown task={task} projectKey={projectKey} subtasks={subtasks} onOpenTask={onOpenTask} />}
          <FormError>{state?.error}</FormError>
          <div className="flex flex-wrap items-center gap-2">
            {task && (
              <HoldToConfirm tone="danger" label="Mantén para eliminar" confirmedLabel="Eliminando…"
                onConfirm={async () => {
                  const fd = new FormData();
                  fd.set("id", task.id);
                  await deleteTask(fd);
                  onClose();
                }} />
            )}
            <SubmitButton className="ml-auto">{task ? "Guardar" : "Crear tarea"}</SubmitButton>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
