"use client";
import { useActionState, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ListPlus, Loader2, Receipt, ScanLine } from "lucide-react";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { EntryForm } from "@/components/finance/forms";
import { createTask } from "@/lib/actions/projects";
import type { ActionState } from "@/lib/actions/result";

type EntryOpts = Omit<React.ComponentProps<typeof EntryForm>, "kind" | "scope">;

const tile =
  "group flex min-h-[64px] min-w-0 flex-col items-center justify-center gap-1.5 rounded-2xl border border-border bg-card px-2 py-3 text-center transition hover:border-brand/40 hover:bg-accent/40 focus-visible:outline-2 focus-visible:outline-brand lg:flex-row lg:justify-start lg:gap-3 lg:px-4 lg:text-left";
const iconBox = "grid size-9 shrink-0 place-items-center rounded-xl bg-brand/12 text-brand transition group-hover:bg-brand group-hover:text-black";

/** Acciones de un toque: registrar un gasto, escanear un recibo y crear una tarea, sin salir del Inicio. */
export function QuickActions({ entry, projects, scope }: { entry: EntryOpts; projects: { id: string; name: string }[]; scope: "business" | "personal" }) {
  const [open, setOpen] = useState<"expense" | "task" | null>(null);
  return (
    <div className="grid grid-cols-3 gap-2">
      <button type="button" className={tile} onClick={() => setOpen("expense")}>
        <span className={iconBox}><Receipt className="size-[18px]" /></span>
        <span className="min-w-0">
          <span className="block text-[12px] font-medium leading-tight lg:text-[13px]">Registrar gasto</span>
          <span className="hidden truncate text-[11px] text-muted-foreground lg:block">Monto, categoría y cuenta</span>
        </span>
      </button>
      <Link href="/finanzas/escanear" className={tile}>
        <span className={iconBox}><ScanLine className="size-[18px]" /></span>
        <span className="min-w-0">
          <span className="block text-[12px] font-medium leading-tight lg:text-[13px]">Escanear recibo</span>
          <span className="hidden truncate text-[11px] text-muted-foreground lg:block">Foto o PDF; Matrix lo lee</span>
        </span>
      </Link>
      <button type="button" className={tile} onClick={() => setOpen("task")} disabled={!projects.length} title={projects.length ? undefined : "Crea un proyecto primero"}>
        <span className={iconBox}><ListPlus className="size-[18px]" /></span>
        <span className="min-w-0">
          <span className="block text-[12px] font-medium leading-tight lg:text-[13px]">Nueva tarea</span>
          <span className="hidden truncate text-[11px] text-muted-foreground lg:block">En cualquier proyecto activo</span>
        </span>
      </button>

      <Dialog open={open === "expense"} onOpenChange={(o) => setOpen(o ? "expense" : null)}>
        <DialogContent title="Registrar gasto" description="Se guarda en Finanzas → Movimientos." className="max-w-2xl">
          <EntryForm kind="expense" scope={scope} {...entry} />
        </DialogContent>
      </Dialog>
      <Dialog open={open === "task"} onOpenChange={(o) => setOpen(o ? "task" : null)}>
        <DialogContent title="Nueva tarea" description="Se añade a la columna «Por hacer» del proyecto.">
          <TaskForm projects={projects} onDone={() => setOpen(null)} />
        </DialogContent>
      </Dialog>
    </div>
  );
}

const field = "h-10 w-full rounded-lg border border-border bg-background px-3 text-sm";

function TaskForm({ projects, onDone }: { projects: { id: string; name: string }[]; onDone: () => void }) {
  const router = useRouter();
  const [state, action, pending] = useActionState<ActionState, FormData>(createTask, undefined);
  useEffect(() => {
    if (state && "ok" in state && state.ok) {
      router.refresh();
      onDone();
    }
  }, [state, router, onDone]);
  return (
    <form action={action} className="grid gap-3">
      <label className="grid gap-1 text-xs text-muted-foreground">
        Proyecto
        <select name="projectId" className={field} defaultValue={projects[0]?.id} required>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>{p.name}</option>
          ))}
        </select>
      </label>
      <label className="grid gap-1 text-xs text-muted-foreground">
        Tarea
        <Input name="title" placeholder="¿Qué hay que hacer?" required maxLength={200} autoFocus />
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label className="grid gap-1 text-xs text-muted-foreground">
          Para
          <input type="date" name="dueDate" className={field} />
        </label>
        <label className="grid gap-1 text-xs text-muted-foreground">
          Prioridad
          <select name="priority" className={field} defaultValue="medium">
            <option value="low">Baja</option>
            <option value="medium">Media</option>
            <option value="high">Alta</option>
            <option value="urgent">Urgente</option>
          </select>
        </label>
      </div>
      {state && "error" in state && state.error && <p role="alert" className="text-xs text-destructive">{state.error}</p>}
      <button type="submit" disabled={pending} className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-brand px-4 text-sm font-medium text-black disabled:opacity-60">
        {pending && <Loader2 className="size-4 animate-spin" />} Crear tarea
      </button>
    </form>
  );
}
