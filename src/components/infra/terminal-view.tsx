"use client";
import "@xterm/xterm/css/xterm.css";
import { useCallback, useEffect, useRef, useState } from "react";
import { AlertTriangle, Loader2, Plug, PlugZap } from "lucide-react";
import { openTerminal } from "@/lib/actions/infra";
import { confirmStepUp } from "@/lib/actions/vault";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export type Status = "idle" | "auth" | "connecting" | "ready" | "closed" | "error";

export function TerminalSession({ serverId, visible, autoConnect, onStatus }: { serverId: string; visible: boolean; autoConnect?: boolean; onStatus?: (s: Status) => void }) {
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
    if (visible) setTimeout(() => {
      fitRef.current?.fit();
      termRef.current?.focus();
    }, 0);
  }, [visible]);

  useEffect(() => {
    onStatus?.(status);
  }, [status, onStatus]);

  const started = useRef(false);
  useEffect(() => {
    if (autoConnect && !started.current) {
      started.current = true;
      void connect();
    }
  }, [autoConnect, connect]);

  // El panel cambia de alto: reajusta columnas y filas.
  useEffect(() => {
    if (!box.current) return;
    const ro = new ResizeObserver(() => fitRef.current?.fit());
    ro.observe(box.current);
    return () => ro.disconnect();
  }, []);

  const answer = (ok: boolean) => {
    wsRef.current?.send(JSON.stringify({ t: ok ? "confirm" : "cancel" }));
    setConfirm(null);
    termRef.current?.focus();
  };

  return (
    <div className="relative flex h-full min-h-0 flex-col gap-1.5">
      <div className="flex shrink-0 items-center gap-2 text-xs text-muted-foreground">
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
      <div ref={box} className="min-h-0 flex-1 overflow-hidden rounded-lg border border-border bg-[#0b0b0c] p-2" />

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
