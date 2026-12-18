"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import * as M from "@radix-ui/react-dropdown-menu";
import { Archive, ArchiveRestore, Check, ChevronDown, ChevronRight, Delete, ExternalLink, FolderInput, FolderKanban, Mail, MailOpen, MoreHorizontal, Pencil, Pin, PinOff, Plus, Trash2, X } from "lucide-react";
import { updateConversation } from "@/lib/actions/ai";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export type ConvItem = { id: string; title: string; color: string; pinned: boolean; unread: boolean; section: string | null; projectId: string | null; archived: boolean };
type Project = { id: string; name: string; color: string };

const itemCls = "flex h-9 cursor-default select-none items-center gap-2.5 rounded-lg px-2.5 text-[13px] outline-none data-[highlighted]:bg-accent data-[disabled]:opacity-50";
const contentCls = "z-50 min-w-60 rounded-xl border border-border bg-popover p-1.5 text-popover-foreground shadow-2xl";
const Kbd = ({ children }: { children: React.ReactNode }) => <span className="ml-auto pl-4 text-[11px] text-muted-foreground">{children}</span>;

export function ConversationList({ items, projects, currentId }: { items: ConvItem[]; projects: Project[]; currentId?: string }) {
  const router = useRouter();
  const [list, setList] = useState(items);
  const [, start] = useTransition();
  const [renaming, setRenaming] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<ConvItem | null>(null);
  const [newSection, setNewSection] = useState<ConvItem | null>(null);
  const [error, setError] = useState("");
  const [open, setOpen] = useState<Record<string, boolean>>({ __archived: false });
  // Cuando el servidor manda la lista nueva, sustituye a la optimista.
  const [prev, setPrev] = useState(items);
  if (prev !== items) {
    setPrev(items);
    setList(items);
  }

  const sections = useMemo(() => [...new Set(list.map((c) => c.section).filter((s): s is string => !!s))].sort((a, b) => a.localeCompare(b, "es")), [list]);

  const act = (c: ConvItem, op: Parameters<typeof updateConversation>[1], local: Partial<ConvItem> | "remove") => {
    setError("");
    setList((l) => (local === "remove" ? l.filter((x) => x.id !== c.id) : l.map((x) => (x.id === c.id ? { ...x, ...local } : x))));
    start(async () => {
      const r = await updateConversation(c.id, op);
      if (r.error) {
        setError(r.error);
        setList(items);
        return;
      }
      if (local === "remove" && c.id === currentId) router.push("/ia");
      else router.refresh();
    });
  };

  const ctx: RowCtx = { currentId, renaming, setRenaming, act, setConfirmDelete, setNewSection, projects, sections };
  const pinned = list.filter((c) => !c.archived && c.pinned);
  const bySection = sections.map((s) => [s, list.filter((c) => !c.archived && !c.pinned && c.section === s)] as const).filter(([, l]) => l.length);
  const recent = list.filter((c) => !c.archived && !c.pinned && !c.section);
  const archived = list.filter((c) => c.archived);

  const group = (key: string, label: string, rows: ConvItem[], defaultOpen = true) => {
    if (!rows.length) return null;
    const isOpen = open[key] ?? defaultOpen;
    return (
      <div key={key} className="grid gap-0.5">
        <button onClick={() => setOpen((o) => ({ ...o, [key]: !isOpen }))} className="flex h-7 items-center gap-1 px-3 text-[11px] font-medium text-muted-foreground hover:text-foreground" aria-expanded={isOpen}>
          {label}
          {isOpen ? <ChevronDown className="size-3" /> : <ChevronRight className="size-3" />}
          <span className="ml-auto font-normal tabular-nums opacity-60">{rows.length}</span>
        </button>
        {isOpen && rows.map((c) => <Row key={c.id} c={c} x={ctx} />)}
      </div>
    );
  };

  return (
    <nav className="grid flex-1 content-start gap-2 overflow-y-auto" aria-label="Conversaciones">
      {error && <p className="px-3 text-[11px] text-destructive">{error}</p>}
      {group("__pinned", "Fijadas", pinned)}
      {bySection.map(([s, rows]) => group(`s:${s}`, s, [...rows]))}
      {group("__recent", "Recientes", recent)}
      {group("__archived", "Archivadas", archived, false)}
      {!list.length && <p className="px-3 text-xs text-muted-foreground">Aún no hay conversaciones.</p>}

      <Dialog open={!!confirmDelete} onOpenChange={(o) => !o && setConfirmDelete(null)}>
        <DialogContent title="Eliminar conversación" description={confirmDelete ? `Se borrará «${confirmDelete.title}» con todos sus mensajes. No se puede deshacer.` : undefined}>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setConfirmDelete(null)}>
              Cancelar
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                const c = confirmDelete!;
                setConfirmDelete(null);
                act(c, { op: "delete" }, "remove");
              }}
            >
              <Trash2 /> Eliminar
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={!!newSection} onOpenChange={(o) => !o && setNewSection(null)}>
        <DialogContent title="Nueva sección" description="Agrupa conversaciones en la barra lateral (p. ej. Clientes, Ideas, Código).">
          <form
            className="grid gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              const name = String(new FormData(e.currentTarget).get("name") ?? "").trim().slice(0, 60);
              const c = newSection!;
              setNewSection(null);
              if (name) act(c, { op: "section", section: name }, { section: name });
            }}
          >
            <input name="name" autoFocus maxLength={60} required className="h-9 rounded-md border border-border bg-background px-3 text-sm" placeholder="Nombre de la sección" />
            <div className="flex justify-end">
              <Button type="submit">Crear y mover</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </nav>
  );
}

type RowCtx = {
  currentId?: string;
  renaming: string | null;
  setRenaming: (id: string | null) => void;
  act: (c: ConvItem, op: Parameters<typeof updateConversation>[1], local: Partial<ConvItem> | "remove") => void;
  setConfirmDelete: (c: ConvItem) => void;
  setNewSection: (c: ConvItem) => void;
  projects: Project[];
  sections: string[];
};

function Row({ c, x }: { c: ConvItem; x: RowCtx }) {
const { currentId, renaming, setRenaming, act, setConfirmDelete, setNewSection, projects, sections } = x;
  const [menu, setMenu] = useState(false);
  const current = currentId === c.id;
  if (renaming === c.id) return <RenameInput c={c} onDone={(title) => (setRenaming(null), title && title !== c.title && act(c, { op: "rename", title }, { title }))} />;
  const shortcut = (e: React.KeyboardEvent) => {
    const k = e.key.toLowerCase();
    const run = (f: () => void) => {
      e.preventDefault();
      setMenu(false);
      f();
    };
    if (k === "u") run(() => act(c, { op: "unread", value: !c.unread }, { unread: !c.unread }));
    else if (k === "p") run(() => act(c, { op: "pin", value: !c.pinned }, { pinned: !c.pinned }));
    else if (k === "r") run(() => setRenaming(c.id));
    else if (k === "a") run(() => act(c, { op: "archive", value: !c.archived }, { archived: !c.archived, pinned: false }));
    else if (k === "backspace" || k === "delete") run(() => setConfirmDelete(c));
  };
  return (
    <M.Root open={menu} onOpenChange={setMenu} modal={false}>
      <div
        className={cn("group relative flex h-8 items-center rounded-lg text-[13px] text-muted-foreground hover:bg-accent hover:text-foreground", (current || menu) && "bg-accent text-foreground")}
        onContextMenu={(e) => {
          e.preventDefault();
          setMenu(true);
        }}
      >
        <Link href={`/ia/${c.id}`} className="flex h-full min-w-0 flex-1 items-center gap-2.5 pl-3 pr-8" title={c.title}>
          <span className="size-1.5 shrink-0 rounded-full" style={{ background: c.color }} />
          <span className={cn("flex-1 truncate", c.unread && "font-semibold text-foreground")}>{c.title}</span>
          {c.unread && <span className="size-2 shrink-0 rounded-full bg-brand group-hover:hidden" aria-label="No leída" />}
          {c.pinned && !c.unread && <Pin className="size-3 shrink-0 group-hover:hidden" />}
        </Link>
        <M.Trigger asChild>
          <button
            className={cn("absolute right-1 grid size-6 place-items-center rounded-md bg-accent text-muted-foreground opacity-0 hover:bg-background hover:text-foreground focus-visible:opacity-100 group-hover:opacity-100 [@media(hover:none)]:opacity-100", (menu || current) && "opacity-100")}
            aria-label={`Opciones de ${c.title}`}
          >
            <MoreHorizontal className="size-4" />
          </button>
        </M.Trigger>
      </div>
      <M.Portal>
        <M.Content align="start" sideOffset={4} className={contentCls} onKeyDown={shortcut} onCloseAutoFocus={(e) => e.preventDefault()}>
          <M.Item className={itemCls} onSelect={() => window.open(`/ventana/ia/${c.id}`, `matrix-ia-${c.id}`, "popup=yes,width=560,height=820")}>
            <ExternalLink className="size-4 opacity-70" /> Mover a una ventana nueva
          </M.Item>
          <M.Item className={itemCls} onSelect={() => act(c, { op: "unread", value: !c.unread }, { unread: !c.unread })}>
            {c.unread ? <MailOpen className="size-4 opacity-70" /> : <Mail className="size-4 opacity-70" />} {c.unread ? "Marcar como leído" : "Marcar como no leído"}
            <Kbd>U</Kbd>
          </M.Item>
          <M.Separator className="my-1 h-px bg-border" />
          {!c.archived && (
            <M.Item className={itemCls} onSelect={() => act(c, { op: "pin", value: !c.pinned }, { pinned: !c.pinned })}>
              {c.pinned ? <PinOff className="size-4 opacity-70" /> : <Pin className="size-4 opacity-70" />} {c.pinned ? "Desfijar" : "Fijar"}
              <Kbd>P</Kbd>
            </M.Item>
          )}
          <M.Item className={itemCls} onSelect={() => setTimeout(() => setRenaming(c.id), 0)}>
            <Pencil className="size-4 opacity-70" /> Cambiar nombre
            <Kbd>R</Kbd>
          </M.Item>
          <M.Sub>
            <M.SubTrigger className={itemCls}>
              <FolderKanban className="size-4 opacity-70" /> Mover a proyecto
              <ChevronRight className="ml-auto size-4 opacity-60" />
            </M.SubTrigger>
            <M.Portal>
              <M.SubContent sideOffset={6} className={cn(contentCls, "max-h-80 overflow-y-auto")}>
                <M.Item className={itemCls} onSelect={() => act(c, { op: "project", projectId: null }, { projectId: null })}>
                  <span className="size-4">{!c.projectId && <Check className="size-4" />}</span> Sin proyecto
                </M.Item>
                {projects.length > 0 && <M.Separator className="my-1 h-px bg-border" />}
                {projects.map((p) => (
                  <M.Item key={p.id} className={itemCls} onSelect={() => act(c, { op: "project", projectId: p.id }, { projectId: p.id })}>
                    <span className="grid size-4 place-items-center">{c.projectId === p.id ? <Check className="size-4" /> : <span className="size-2 rounded-full" style={{ background: p.color }} />}</span>
                    <span className="truncate">{p.name}</span>
                  </M.Item>
                ))}
              </M.SubContent>
            </M.Portal>
          </M.Sub>
          <M.Sub>
            <M.SubTrigger className={itemCls}>
              <FolderInput className="size-4 opacity-70" /> Mover a la sección
              <ChevronRight className="ml-auto size-4 opacity-60" />
            </M.SubTrigger>
            <M.Portal>
              <M.SubContent sideOffset={6} className={cn(contentCls, "max-h-80 overflow-y-auto")}>
                <M.Item className={itemCls} onSelect={() => act(c, { op: "section", section: null }, { section: null })}>
                  <span className="size-4">{!c.section && <Check className="size-4" />}</span> Recientes
                </M.Item>
                {sections.map((s) => (
                  <M.Item key={s} className={itemCls} onSelect={() => act(c, { op: "section", section: s }, { section: s })}>
                    <span className="size-4">{c.section === s && <Check className="size-4" />}</span>
                    <span className="truncate">{s}</span>
                  </M.Item>
                ))}
                <M.Separator className="my-1 h-px bg-border" />
                <M.Item className={itemCls} onSelect={() => setTimeout(() => setNewSection(c), 0)}>
                  <Plus className="size-4 opacity-70" /> Nueva sección…
                </M.Item>
              </M.SubContent>
            </M.Portal>
          </M.Sub>
          <M.Separator className="my-1 h-px bg-border" />
          <M.Item className={itemCls} onSelect={() => act(c, { op: "archive", value: !c.archived }, { archived: !c.archived, pinned: false })}>
            {c.archived ? <ArchiveRestore className="size-4 opacity-70" /> : <Archive className="size-4 opacity-70" />} {c.archived ? "Desarchivar" : "Archivar"}
            <Kbd>A</Kbd>
          </M.Item>
          <M.Item className={cn(itemCls, "text-destructive data-[highlighted]:bg-destructive/15")} onSelect={() => setTimeout(() => setConfirmDelete(c), 0)}>
            <Trash2 className="size-4" /> Eliminar
            <Kbd>
              <Delete className="size-3.5" />
            </Kbd>
          </M.Item>
        </M.Content>
      </M.Portal>
    </M.Root>
  );
}


function RenameInput({ c, onDone }: { c: ConvItem; onDone: (title: string | null) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  const done = useRef(false);
  useEffect(() => {
    ref.current?.focus();
    ref.current?.select();
  }, []);
  const finish = (v: string | null) => {
    if (done.current) return;
    done.current = true;
    onDone(v);
  };
  return (
    <div className="flex h-8 items-center gap-1 rounded-lg bg-accent px-1.5">
      <input
        ref={ref}
        defaultValue={c.title}
        maxLength={200}
        aria-label="Nuevo nombre"
        className="h-7 min-w-0 flex-1 rounded-md border border-ring bg-background px-2 text-[13px] outline-none"
        onKeyDown={(e) => {
          if (e.key === "Enter") finish(e.currentTarget.value.trim() || null);
          if (e.key === "Escape") finish(null);
        }}
        onBlur={(e) => finish(e.currentTarget.value.trim() || null)}
      />
      <button className="grid size-6 place-items-center rounded-md hover:bg-background" aria-label="Cancelar" onMouseDown={(e) => (e.preventDefault(), finish(null))}>
        <X className="size-3.5" />
      </button>
    </div>
  );
}
