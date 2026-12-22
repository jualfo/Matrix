"use client";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { ChevronLeft, ChevronRight, File, FileCode, FilePlus, FolderClosed, FolderOpen, FolderPlus, Loader2, Pencil, RefreshCw, Save, Trash2, X } from "lucide-react";
import { fsDelete, fsList, fsMkdir, fsRead, fsRename, fsWrite } from "@/lib/actions/project-files";
import type { FileEntry } from "@/lib/infra/sftp";
import { Button } from "@/components/ui/button";
import { FolderStack } from "@/components/arc/folder-stack/folder-stack";
import { cn } from "@/lib/utils";

type Open = { path: string; content: string | null; original: string | null; mtime: number; size: number; binary: boolean };
const kb = (n: number) => (n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : n > 1024 ? `${Math.round(n / 1024)} KB` : `${n} B`);
const HIDE = new Set([".git", "node_modules", ".next", ".matrix-backups"]);
const tz = "America/Santo_Domingo";

/** Explorador y editor de la carpeta del proyecto en su servidor (por SFTP, con copia antes de guardar). */
export function ServerFiles({ projectId, root, serverName }: { projectId: string; root: string; serverName: string }) {
  const [tree, setTree] = useState<Record<string, FileEntry[]>>({});
  const [expanded, setExpanded] = useState<Set<string>>(new Set([""]));
  const [loading, setLoading] = useState<Set<string>>(new Set());
  const [file, setFile] = useState<Open | null>(null);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [showHidden, setShowHidden] = useState(false);
  const [saving, startSave] = useTransition();
  const area = useRef<HTMLTextAreaElement>(null);
  const dirty = !!file && file.content !== file.original;

  const load = useCallback(
    async (dir: string) => {
      setLoading((s) => new Set(s).add(dir));
      const r = await fsList(projectId, dir);
      setLoading((s) => {
        const n = new Set(s);
        n.delete(dir);
        return n;
      });
      if (!r.ok) return setError(r.error);
      setError("");
      setTree((t) => ({ ...t, [dir]: r.data }));
    },
    [projectId],
  );

  useEffect(() => {
    const t = setTimeout(() => void load(""), 0);
    return () => clearTimeout(t);
  }, [load]);

  // Avisa antes de salir con cambios sin guardar.
  useEffect(() => {
    if (!dirty) return;
    const h = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [dirty]);

  const toggle = (dir: string) => {
    setExpanded((s) => {
      const n = new Set(s);
      if (n.has(dir)) n.delete(dir);
      else {
        n.add(dir);
        if (!tree[dir]) void load(dir);
      }
      return n;
    });
  };

  const openFile = async (path: string) => {
    if (dirty && !window.confirm("Tienes cambios sin guardar. ¿Descartarlos?")) return;
    setNote("");
    setFile({ path, content: null, original: null, mtime: 0, size: 0, binary: false });
    const r = await fsRead(projectId, path);
    if (!r.ok) {
      setFile(null);
      return setError(r.error);
    }
    setFile({ path, ...r.data, original: r.data.content });
  };

  const save = () =>
    startSave(async () => {
      if (!file || file.content == null) return;
      const r = await fsWrite(projectId, file.path, file.content, file.mtime || undefined);
      if (!r.ok) return setError(r.error);
      setError("");
      setFile({ ...file, original: file.content, mtime: r.data.mtime, size: r.data.size });
      setNote(`Guardado ${new Intl.DateTimeFormat("es-DO", { timeZone: tz, timeStyle: "short" }).format(new Date())}. Copia anterior en .matrix-backups/`);
    });

  const parentOf = (p: string) => (p.includes("/") ? p.slice(0, p.lastIndexOf("/")) : "");
  const newEntry = async (kind: "file" | "dir") => {
    const base = file ? parentOf(file.path) : "";
    const name = window.prompt(kind === "file" ? `Nuevo archivo en /${base}` : `Nueva carpeta en /${base}`);
    if (!name?.trim()) return;
    const path = [base, name.trim()].filter(Boolean).join("/");
    const r = kind === "file" ? await fsWrite(projectId, path, "") : await fsMkdir(projectId, path);
    if (!r.ok) return setError(r.error);
    await load(base);
    if (kind === "file") void openFile(path);
  };
  const rename = async (e: FileEntry) => {
    const to = window.prompt("Nuevo nombre", e.name);
    if (!to || to === e.name) return;
    const dest = [parentOf(e.path), to].filter(Boolean).join("/");
    const r = await fsRename(projectId, e.path, dest);
    if (!r.ok) return setError(r.error);
    if (file?.path === e.path) setFile({ ...file, path: dest });
    await load(parentOf(e.path));
  };
  const remove = async (e: FileEntry) => {
    if (!window.confirm(`¿Borrar ${e.path} del servidor? No se puede deshacer.`)) return;
    const r = await fsDelete(projectId, e.path);
    if (!r.ok) return setError(r.error);
    if (file?.path === e.path) setFile(null);
    await load(parentOf(e.path));
  };

  const Row = ({ e, depth }: { e: FileEntry; depth: number }) => {
    const isDir = e.type === "dir";
    const open = expanded.has(e.path);
    return (
      <>
        <div className={cn("group flex h-8 items-center gap-1.5 rounded-md pr-1 text-[13px] hover:bg-accent", file?.path === e.path && "bg-accent font-medium")} style={{ paddingLeft: 6 + depth * 14 }}>
          <button onClick={() => (isDir ? toggle(e.path) : void openFile(e.path))} className="flex min-w-0 flex-1 items-center gap-1.5 text-left">
            {isDir ? (
              <>
                <ChevronRight className={cn("size-3 shrink-0 text-muted-foreground transition-transform", open && "rotate-90")} />
                {open ? <FolderOpen className="size-4 shrink-0 text-amber-400" /> : <FolderClosed className="size-4 shrink-0 text-amber-400" />}
              </>
            ) : (
              <>
                <span className="w-3 shrink-0" />
                {/\.(tsx?|jsx?|php|py|css|scss|html?|json|ya?ml|md|sh|sql|env|conf|ini|toml|rb|go|rs|vue|svelte)$/i.test(e.name) ? <FileCode className="size-4 shrink-0 text-sky-400" /> : <File className="size-4 shrink-0 text-muted-foreground" />}
              </>
            )}
            <span className="truncate">{e.name}</span>
            {loading.has(e.path) && <Loader2 className="size-3 shrink-0 animate-spin text-muted-foreground" />}
          </button>
          <span className="flex shrink-0 opacity-0 group-hover:opacity-100 [@media(hover:none)]:opacity-100">
            <button onClick={() => rename(e)} className="rounded p-1 text-muted-foreground hover:bg-background hover:text-foreground" aria-label={`Renombrar ${e.name}`}>
              <Pencil className="size-3" />
            </button>
            <button onClick={() => remove(e)} className="rounded p-1 text-muted-foreground hover:bg-background hover:text-destructive" aria-label={`Borrar ${e.name}`}>
              <Trash2 className="size-3" />
            </button>
          </span>
        </div>
        {isDir && open && (tree[e.path] ?? []).filter((c) => showHidden || !HIDE.has(c.name)).map((c) => <Row key={c.path} e={c} depth={depth + 1} />)}
      </>
    );
  };

  const lines = file?.content != null ? file.content.split("\n").length : 0;
  // Carpetas abiertas con imágenes: se muestran como Folder stack para hojearlas.
  const galleries = Object.entries(tree)
    .map(([dir, list]) => [dir, list.filter((e) => e.type === "file" && /\.(png|jpe?g|gif|webp|avif)$/i.test(e.name) && e.size < 8_000_000)] as const)
    .filter(([, imgs]) => imgs.length > 0)
    .slice(0, 4);

  return (
    <div className="grid min-w-0 gap-3">
      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        <span className="min-w-0 truncate font-mono">
          {serverName}:{root}
        </span>
        <div className="ml-auto flex flex-wrap items-center justify-end gap-1">
          <label className="mr-2 flex shrink-0 items-center gap-1.5 whitespace-nowrap">
            <input type="checkbox" checked={showHidden} onChange={(e) => setShowHidden(e.target.checked)} className="size-3.5" /> Ocultos
          </label>
          <Button size="sm" variant="outline" onClick={() => newEntry("file")}>
            <FilePlus /> Archivo
          </Button>
          <Button size="sm" variant="outline" onClick={() => newEntry("dir")}>
            <FolderPlus /> Carpeta
          </Button>
          <Button size="icon-sm" variant="ghost" onClick={() => [...expanded].forEach((d) => void load(d))} aria-label="Recargar">
            <RefreshCw />
          </Button>
        </div>
      </div>
      {error && (
        <p className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
          <span className="flex-1">{error}</span>
          <button onClick={() => setError("")} aria-label="Cerrar">
            <X className="size-3.5" />
          </button>
        </p>
      )}
      <div className="grid min-h-[70dvh] min-w-0 overflow-hidden rounded-xl border border-border md:grid-cols-[18rem_minmax(0,1fr)]">
        <nav className={cn("min-w-0 overflow-y-auto border-border p-1.5 md:max-h-[78dvh] md:border-r", file && "max-md:hidden")} aria-label="Archivos">
          {!tree[""] && !error && (
            <p className="flex items-center gap-2 p-3 text-xs text-muted-foreground">
              <Loader2 className="size-3.5 animate-spin" /> Conectando por SSH…
            </p>
          )}
          {(tree[""] ?? []).filter((c) => showHidden || !HIDE.has(c.name)).map((e) => (
            <Row key={e.path} e={e} depth={0} />
          ))}
        </nav>
        <section className={cn("flex min-w-0 flex-col", !file && "max-md:hidden")}>
          {!file ? (
            <div className="grid flex-1 content-center gap-6 p-6">
              <p className="text-center text-sm text-muted-foreground">Elige un archivo para verlo o editarlo.</p>
              {galleries.length > 0 && (
                <div className="grid gap-4 sm:grid-cols-2">
                  {galleries.map(([dir, imgs]) => (
                    <FolderStack
                      key={dir}
                      label={dir || "Raíz"}
                      items={imgs.map((i) => ({ id: i.path, src: `/api/proyectos/${projectId}/archivo?path=${encodeURIComponent(i.path)}`, alt: i.name, title: i.name }))}
                      className="h-[22rem]"
                    />
                  ))}
                </div>
              )}
            </div>
          ) : (
            <>
              <header className="flex min-w-0 items-center gap-2 border-b border-border px-3 py-2">
                <button onClick={() => (!dirty || window.confirm("¿Descartar los cambios?")) && setFile(null)} className="rounded p-1 hover:bg-accent md:hidden" aria-label="Volver">
                  <ChevronLeft className="size-4" />
                </button>
                <p className="min-w-0 flex-1 truncate font-mono text-xs">
                  {file.path}
                  {dirty && <span className="ml-1 text-warning">●</span>}
                </p>
                <span className="hidden text-[11px] text-muted-foreground sm:inline">
                  {kb(file.size)}
                  {lines ? ` · ${lines} líneas` : ""}
                </span>
                {file.content != null && (
                  <Button size="sm" onClick={save} disabled={!dirty || saving}>
                    {saving ? <Loader2 className="animate-spin" /> : <Save />} Guardar
                  </Button>
                )}
              </header>
              {file.original === null && !file.binary ? (
                <p className="flex flex-1 items-center justify-center gap-2 text-xs text-muted-foreground">
                  <Loader2 className="size-3.5 animate-spin" /> Abriendo…
                </p>
              ) : file.binary ? (
                <p className="flex-1 p-6 text-center text-sm text-muted-foreground">Es un archivo binario o muy grande ({kb(file.size)}); no se puede editar aquí.</p>
              ) : (
                <div className="relative flex min-h-0 flex-1">
                  <pre aria-hidden className="pointer-events-none hidden select-none overflow-hidden border-r border-border bg-muted/30 px-2 py-3 text-right font-mono text-[12px] leading-5 text-muted-foreground sm:block">
                    {Array.from({ length: lines }, (_, i) => i + 1).join("\n")}
                  </pre>
                  <textarea
                    ref={area}
                    value={file.content ?? ""}
                    spellCheck={false}
                    wrap="off"
                    onChange={(e) => setFile({ ...file, content: e.target.value })}
                    onScroll={(e) => {
                      const pre = e.currentTarget.previousElementSibling as HTMLElement | null;
                      if (pre) pre.scrollTop = e.currentTarget.scrollTop;
                    }}
                    onKeyDown={(e) => {
                      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
                        e.preventDefault();
                        if (dirty) save();
                      } else if (e.key === "Tab" && !e.shiftKey) {
                        e.preventDefault();
                        const t = e.currentTarget;
                        const { selectionStart: a, selectionEnd: b } = t;
                        const next = `${t.value.slice(0, a)}  ${t.value.slice(b)}`;
                        setFile({ ...file, content: next });
                        requestAnimationFrame(() => t.setSelectionRange(a + 2, a + 2));
                      }
                    }}
                    className="min-h-[60dvh] min-w-0 flex-1 resize-none overflow-auto bg-background px-3 py-3 font-mono text-[12px] leading-5 outline-none"
                    aria-label={`Contenido de ${file.path}`}
                  />
                </div>
              )}
              {note && <p className="border-t border-border px-3 py-1.5 text-[11px] text-muted-foreground">{note}</p>}
            </>
          )}
        </section>
      </div>
      <p className="text-[11px] text-muted-foreground">Ctrl/⌘ + S guarda. Si el archivo cambió en el servidor mientras lo editabas, no se sobrescribe. Cada guardado deja la versión anterior en .matrix-backups/.</p>
    </div>
  );
}
