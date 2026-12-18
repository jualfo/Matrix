"use client";
import "@xterm/xterm/css/xterm.css";
import { useCallback, useEffect, useRef, useState } from "react";
import { AlertTriangle, Loader2, Plug, PlugZap, X } from "lucide-react";
import { openTerminal } from "@/lib/actions/infra";
import { confirmStepUp } from "@/lib/actions/vault";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

type Status = "idle" | "auth" | "connecting" | "ready" | "closed" | "error";

/** Pestañas de terminal: una por servidor abierto. */
export function TerminalTabs({ servers, initial }: { servers: { id: string; name: string; host: string }[]; initial?: string }) {
  const [tabs, setTabs] = useState<{ key: string; serverId: string }[]>(() => (initial ? [{ key: `${initial}-0`, serverId: initial }] : []));
  const [active, setActive] = useState(tabs[0]?.key ?? "");
  const add = (serverId: string) => {
    const key = `${serverId}-${Date.now()}`;
    setTabs((t) => [...t, { key, serverId }]);
    setActive(key);
  };
  const close = (key: string) => {
    setTabs((t) => {
      const next = t.filter((x) => x.key !== key);
      if (active === key) setActive(next.at(-1)?.key ?? "");
      return next;
    });
  };
  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap items-center gap-1 border-b border-border pb-2">
        {tabs.map((t) => {
          const s = servers.find((x) => x.id === t.serverId);
          return (
            <div key={t.key} className={cn("flex items-center gap-1 rounded-md border px-2 py-1 text-xs", active === t.key ? "border-foreground" : "border-border text-muted-foreground")}>
              <button onClick={() => setActive(t.key)}>{s?.name ?? "Servidor"}</button>
              <button onClick={() => close(t.key)} aria-label="Cerrar pestaña" className="rounded p-0.5 hover:bg-accent">
                <X className="size-3" />
              </button>
            </div>
          );
        })}
        <select
          className="h-7 rounded-md border border-border bg-background px-2 text-xs"
          value=""
          onChange={(e) => e.target.value && add(e.target.value)}
        >
          <option value="">+ Abrir servidor…</option>
          {servers.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name} ({s.host})
            </option>
          ))}
        </select>
      </div>
      {tabs.length === 0 && <p className="py-16 text-center text-sm text-muted-foreground">Elige un servidor para abrir su terminal.</p>}
      {tabs.map((t) => (
        <div key={t.key} className={active === t.key ? "block" : "hidden"}>
          <TerminalSession serverId={t.serverId} visible={active === t.key} />
        </div>
      ))}
    </div>
  );
}

function TerminalSession({ serverId, visible }: { serverId: string; visible: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const fitRef = useRef<{ fit: () => void } | null>(null);
  const termRef = useRef<{ dispose: () => void; cols: number; rows: number; write: (d: string | Uint8Array) => void; focus: () => void } | null>(null);
  const [status, setStatus] = useState<Status>("idle");
  const [message, setMessage] = useState("");
  const [stepUp, setStepUp] = useState(false);
  const [code, setCode] = useState("");
  const [confirm, setConfirm] = useState<{ command: string; why: string } | null>(null);

  const connect = useCallback(async () => {
    setStatus("auth");
    setMessage("");
    const r = await openTerminal(serverId);
    if ("stepUp" in r) {
      setStatus("idle");
      return setStepUp(true);
    }
    if ("error" in r) {
      setStatus("error");
      return setMessage(r.error);
    }
    const [{ Terminal }, { FitAddon }] = await Promise.all([import("@xterm/xterm"), import("@xterm/addon-fit")]);
    termRef.current?.dispose();
    const term = new Terminal({
      cursorBlink: true,
      fontSize: 13,
      fontFamily: "ui-monospace, 'SF Mono', 'JetBrains Mono', Menlo, monospace",
      theme: { background: "#0b0b0c", foreground: "#e5e5e5", cursor: "#22c55e" },
      scrollback: 5000,
    });
    const fit = new FitAddon();
    term.loadAddon(fit);
    term.open(box.current!);
    fit.fit();
    termRef.current = term;
    fitRef.current = fit;

    const ws = new WebSocket(r.url);
    ws.binaryType = "arraybuffer";
    wsRef.current = ws;
    setStatus("connecting");
    ws.onopen = () => ws.send(JSON.stringify({ t: "auth", ticket: r.ticket, cols: term.cols, rows: term.rows }));
    ws.onmessage = (ev) => {
      if (typeof ev.data !== "string") return term.write(new Uint8Array(ev.data));
      const msg = JSON.parse(ev.data);
      if (msg.t === "status") {
        setStatus(msg.s === "ready" ? "ready" : msg.s === "error" ? "error" : msg.s === "closed" ? "closed" : "connecting");
        if (msg.m) {
          setMessage(msg.m);
          term.write(`\r\n\x1b[90m${msg.m}\x1b[0m\r\n`);
        }
        if (msg.s === "ready") term.focus();
      } else if (msg.t === "confirm") setConfirm({ command: msg.command, why: msg.why });
    };
    ws.onclose = () => setStatus((s) => (s === "error" ? s : "closed"));
    term.onData((d) => ws.readyState === WebSocket.OPEN && ws.send(JSON.stringify({ t: "i", d })));
    term.onResize(({ cols, rows }) => ws.readyState === WebSocket.OPEN && ws.send(JSON.stringify({ t: "r", c: cols, r: rows })));
  }, [serverId]);

  useEffect(() => {
    const onResize = () => fitRef.current?.fit();
    window.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("resize", onResize);
      wsRef.current?.close();
      termRef.current?.dispose();
    };
  }, []);

  useEffect(() => {
    if (visible) setTimeout(() => fitRef.current?.fit(), 0);
  }, [visible]);

  const answer = (ok: boolean) => {
    wsRef.current?.send(JSON.stringify({ t: ok ? "confirm" : "cancel" }));
    setConfirm(null);
    termRef.current?.focus();
  };

  return (
    <div className="relative grid gap-2">
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        <span className={cn("size-2 rounded-full", status === "ready" ? "bg-success" : status === "error" ? "bg-destructive" : "bg-muted-foreground")} />
        {status === "ready" ? "Conectado" : status === "connecting" ? "Conectando…" : status === "error" ? message : status === "closed" ? "Desconectado" : "Sin conectar"}
        <div className="ml-auto flex gap-1">
          {(status === "idle" || status === "closed" || status === "error") && (
            <Button size="sm" onClick={connect}>
              <PlugZap /> {status === "idle" ? "Conectar" : "Reconectar"}
            </Button>
          )}
          {(status === "ready" || status === "connecting") && (
            <Button size="sm" variant="outline" onClick={() => wsRef.current?.close()}>
              <Plug /> Desconectar
            </Button>
          )}
          {status === "auth" && <Loader2 className="size-4 animate-spin" />}
        </div>
      </div>
      <div ref={box} className="h-[65vh] overflow-hidden rounded-lg border border-border bg-[#0b0b0c] p-2" />

      {stepUp && (
        <Overlay>
          <form
            className="grid w-72 gap-3"
            onSubmit={async (e) => {
              e.preventDefault();
              const r = await confirmStepUp(code);
              if (!r.ok) return setMessage(r.error ?? "Código incorrecto");
              setStepUp(false);
              setCode("");
              connect();
            }}
          >
            <p className="text-sm font-medium">Confirma con tu código 2FA</p>
            <p className="text-xs text-muted-foreground">Abrir una terminal es una acción sensible. Valdrá 15 minutos.</p>
            <Input value={code} onChange={(e) => setCode(e.target.value)} inputMode="numeric" maxLength={7} autoFocus className="text-center font-mono tracking-[0.3em]" />
            {message && <p className="text-xs text-destructive">{message}</p>}
            <Button type="submit">Confirmar</Button>
          </form>
        </Overlay>
      )}

      {confirm && (
        <Overlay>
          <div className="grid w-96 gap-3">
            <p className="flex items-center gap-2 text-sm font-medium text-warning">
              <AlertTriangle className="size-4" /> Comando peligroso
            </p>
            <p className="text-xs text-muted-foreground">{confirm.why}</p>
            <pre className="overflow-x-auto rounded-md bg-muted p-2 font-mono text-xs">{confirm.command}</pre>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => answer(false)} autoFocus>
                Cancelar
              </Button>
              <Button variant="destructive" onClick={() => answer(true)}>
                Ejecutar de todos modos
              </Button>
            </div>
          </div>
        </Overlay>
      )}
    </div>
  );
}

function Overlay({ children }: { children: React.ReactNode }) {
  return <div className="absolute inset-0 z-10 grid place-items-center rounded-lg bg-black/70 backdrop-blur-sm">{<div className="rounded-xl border border-border bg-popover p-4 shadow-2xl">{children}</div>}</div>;
}
