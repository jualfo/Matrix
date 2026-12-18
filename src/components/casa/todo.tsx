"use client";
import { useEffect, useState } from "react";
import { Check, Loader2, Plus, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { useCasa } from "./store";

type Item = { uid: string; summary: string; status: "needs_action" | "completed"; due?: string; description?: string };

export function TodoLists() {
  const { states, call } = useCasa();
  const lists = states.filter((s) => s.id.startsWith("todo.")).sort((a, b) => a.name.localeCompare(b.name, "es"));
  const [sel, setSel] = useState<string | null>(null);
  const current = sel ?? lists[0]?.id ?? null;
  const [items, setItems] = useState<{ key: string; list: Item[] } | null>(null);
  const [text, setText] = useState("");
  const [showDone, setShowDone] = useState(false);

  async function load() {
    if (!current) return;
    const r = await call("todo", "get_items", { entity_id: current }, { response: true });
    const resp = r.response as Record<string, { items: Item[] }> | undefined;
    setItems({ key: current, list: resp?.[current]?.items ?? [] });
  }

  useEffect(() => {
    const t = setTimeout(load, 0);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- se recarga al cambiar de lista
  }, [current]);

  if (!lists.length) return <p className="py-10 text-center text-sm text-muted-foreground">Home Assistant no tiene listas (entidades todo.*).</p>;
  const loaded = items?.key === current;
  const open = loaded ? items.list.filter((i) => i.status !== "completed") : [];
  const done = loaded ? items.list.filter((i) => i.status === "completed") : [];
  const act = async (service: string, data: Record<string, unknown>) => {
    await call("todo", service, { entity_id: current, ...data });
    await load();
  };

  return (
    <div className="grid gap-4 md:grid-cols-[14rem_1fr]">
      <nav className="flex gap-1 overflow-x-auto md:flex-col" aria-label="Listas">
        {lists.map((l) => (
          <button key={l.id} onClick={() => setSel(l.id)} className={cn("flex shrink-0 items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-[13px]", current === l.id ? "bg-accent font-medium" : "text-muted-foreground hover:bg-accent/50")}>
            {l.name}
            <span className="text-[11px] tabular-nums text-muted-foreground">{l.state}</span>
          </button>
        ))}
      </nav>
      <section className="grid content-start gap-3">
        <form
          className="flex gap-2"
          onSubmit={async (e) => {
            e.preventDefault();
            const t = text.trim();
            if (!t) return;
            setText("");
            await act("add_item", { item: t });
          }}
        >
          <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Añadir a la lista…" className="h-10 min-w-0 flex-1 rounded-lg border border-border bg-background px-3 text-sm" />
          <button className="grid size-10 place-items-center rounded-lg bg-primary text-primary-foreground" aria-label="Añadir">
            <Plus className="size-4" />
          </button>
        </form>
        {!loaded ? (
          <p className="flex items-center justify-center gap-2 py-8 text-xs text-muted-foreground">
            <Loader2 className="size-3.5 animate-spin" /> Cargando…
          </p>
        ) : (
          <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border">
            {[...open, ...(showDone ? done : [])].map((i) => (
              <li key={i.uid} className="group flex items-center gap-3 px-3 py-2.5">
                <button
                  onClick={() => act("update_item", { item: i.uid, status: i.status === "completed" ? "needs_action" : "completed" })}
                  className={cn("grid size-5 shrink-0 place-items-center rounded-full border", i.status === "completed" ? "border-success bg-success text-white" : "border-border")}
                  aria-label={i.status === "completed" ? `Desmarcar ${i.summary}` : `Completar ${i.summary}`}
                >
                  {i.status === "completed" && <Check className="size-3" />}
                </button>
                <span className={cn("min-w-0 flex-1 text-[14px] wrap-anywhere", i.status === "completed" && "text-muted-foreground line-through")}>
                  {i.summary}
                  {i.due && <span className="block text-[11px] text-muted-foreground">Para {i.due}</span>}
                </span>
                <button onClick={() => act("remove_item", { item: i.uid })} className="rounded p-1 text-muted-foreground opacity-0 hover:text-destructive group-hover:opacity-100 [@media(hover:none)]:opacity-100" aria-label={`Borrar ${i.summary}`}>
                  <Trash2 className="size-4" />
                </button>
              </li>
            ))}
            {!open.length && !showDone && <li className="p-6 text-center text-xs text-muted-foreground">Nada pendiente.</li>}
          </ul>
        )}
        {done.length > 0 && (
          <div className="flex items-center gap-3 text-xs">
            <button onClick={() => setShowDone((v) => !v)} className="text-muted-foreground underline">
              {showDone ? "Ocultar" : "Ver"} completadas ({done.length})
            </button>
            <button onClick={() => act("remove_completed_items", {})} className="ml-auto text-muted-foreground hover:text-destructive">
              Borrar completadas
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
