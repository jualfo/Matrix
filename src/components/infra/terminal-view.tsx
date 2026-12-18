"use client";
import { TokenInput } from "@/components/ui/otp";
import "@xterm/xterm/css/xterm.css";
import { useCallback, useEffect, useRef, useState } from "react";
import { AlertTriangle, Check, Copy, LoaderCircle, Plug, PlugZap } from "lucide-react";
import { useReducedMotion } from "motion/react";
import { openTerminal } from "@/lib/actions/infra";
import { confirmStepUp } from "@/lib/actions/vault";
import { Button } from "@/components/ui/button";

import { cn } from "@/lib/utils";

export type Status = "idle" | "auth" | "connecting" | "ready" | "closed" | "error";

/** Colores de la terminal de Matrix: panel #101218, prompt esmeralda y comandos en celeste. */
const THEME = {
  background: "#101218",
  foreground: "#e4e4e7",
  cursor: "#6ee7b7",
  cursorAccent: "#101218",
  selectionBackground: "#6ee7b740",
  black: "#18181b",
  red: "#fca5a5",
  green: "#6ee7b7",
  yellow: "#fde68a",
  blue: "#7dd3fc",
  magenta: "#d8b4fe",
  cyan: "#67e8f9",
  white: "#e4e4e7",
  brightBlack: "#a1a1aa",
  brightRed: "#fecaca",
  brightGreen: "#a7f3d0",
  brightYellow: "#fef3c7",
  brightBlue: "#bae6fd",
  brightMagenta: "#e9d5ff",
  brightCyan: "#a5f3fc",
  brightWhite: "#fafafa",
};
const control = "grid size-8 shrink-0 place-items-center rounded-lg text-zinc-300 hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-emerald-300 disabled:opacity-40";
const clock = (ms: number) => {
  const s = Math.floor(ms / 1000);
  const h = Math.floor(s / 3600);
  const mm = String(Math.floor((s % 3600) / 60));
  const ss = String(s % 60).padStart(2, "0");
  return h ? `${h}:${mm.padStart(2, "0")}:${ss}` : `${mm}:${ss}`;
};

export function TerminalSession({ serverId, visible, autoConnect, onStatus, label }: { serverId: string; visible: boolean; autoConnect?: boolean; onStatus?: (s: Status) => void; label?: string }) {
  const reduce = useReducedMotion();
  const [since, setSince] = useState(0);
  const [now, setNow] = useState(0);
  const [copy, setCopy] = useState("");
  const box = useRef<HTMLDivElement>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const fitRef = useRef<{ fit: () => void } | null>(null);
  const termRef = useRef<{ dispose: () => void; cols: number; rows: number; write: (d: string | Uint8Array) => void; focus: () => void; getSelection: () => string; hasSelection: () => boolean } | null>(null);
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
      cursorBlink: !reduce,
      cursorStyle: "bar",
      fontSize: window.matchMedia("(min-width: 640px)").matches ? 14 : 12,
      lineHeight: 1.45,
      fontFamily: "ui-monospace, 'SF Mono', 'JetBrains Mono', Menlo, monospace",
      theme: THEME,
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
        if (msg.s === "ready") {
          setSince(Date.now());
          term.focus();
        }
      } else if (msg.t === "confirm") setConfirm({ command: msg.command, why: msg.why });
    };
    ws.onclose = () => setStatus((s) => (s === "error" ? s : "closed"));
    term.onData((d) => ws.readyState === WebSocket.OPEN && ws.send(JSON.stringify({ t: "i", d })));
    term.onResize(({ cols, rows }) => ws.readyState === WebSocket.OPEN && ws.send(JSON.stringify({ t: "r", c: cols, r: rows })));
  }, [serverId, reduce]);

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

  // Tiempo de sesión en el pie, como el reloj de la demostración.
  useEffect(() => {
    if (status !== "ready" || !visible) return;
    const tick = () => setNow(Date.now());
    tick();
    const id = window.setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [status, visible]);
  useEffect(() => {
    if (!copy) return;
    const id = window.setTimeout(() => setCopy(""), 2400);
    return () => clearTimeout(id);
  }, [copy]);

  const copySelection = async () => {
    const text = termRef.current?.getSelection() ?? "";
    if (!text) return setCopy("Selecciona texto para copiar");
    try {
      await navigator.clipboard.writeText(text);
      setCopy("Copiado");
    } catch {
      setCopy("No se pudo copiar");
    }
    termRef.current?.focus();
  };

  const answer = (ok: boolean) => {
    wsRef.current?.send(JSON.stringify({ t: ok ? "confirm" : "cancel" }));
    setConfirm(null);
    termRef.current?.focus();
  };

  const busy = status === "auth" || status === "connecting";
  const text = status === "ready" ? "Conectado" : busy ? "Conectando…" : status === "error" ? message || "Error" : status === "closed" ? "Desconectado" : "Sin conectar";
  return (
    <div className="relative flex h-full min-h-0 flex-col text-zinc-200">
      <div className="relative min-h-0 flex-1 overflow-hidden px-3 pt-2">
        <div ref={box} className="h-full" />
        {busy && (
          <div className="pointer-events-none absolute left-4 top-3 flex items-center gap-2 font-mono text-xs text-zinc-400" role="status">
            <LoaderCircle size={13} className={reduce ? "" : "animate-spin"} />
            <span>{status === "auth" ? "Abriendo sesión…" : "Conectando por SSH…"}</span>
            <div className="h-1 w-28 overflow-hidden rounded bg-white/10">
              <div className={cn("h-full rounded bg-emerald-300", reduce ? "w-1/2" : "w-1/3 animate-[matrix-term-load_1.1s_ease-in-out_infinite]")} />
            </div>
          </div>
        )}
      </div>
      <div className="flex h-11 shrink-0 items-center gap-2 border-t border-white/10 px-2 text-xs">
        {status === "ready" || busy ? (
          <button className={control} aria-label="Desconectar" title="Desconectar" onClick={() => wsRef.current?.close()} disabled={status === "auth"}>
            <Plug size={15} />
          </button>
        ) : (
          <button className={control} aria-label={status === "idle" ? "Conectar" : "Reconectar"} title={status === "idle" ? "Conectar" : "Reconectar"} onClick={connect}>
            <PlugZap size={15} className="text-emerald-300" />
          </button>
        )}
        <span className={cn("size-2 shrink-0 rounded-full", status === "ready" ? "bg-emerald-300" : status === "error" ? "bg-red-400" : busy ? "bg-amber-300" : "bg-zinc-500")} />
        <span className={cn("min-w-0 truncate", status === "error" ? "text-red-300" : "text-zinc-300")}>
          {text}
          {label && <span className="text-zinc-500"> · {label}</span>}
        </span>
        <span role="status" className="ml-auto shrink-0 text-zinc-400">{copy}</span>
        <button className={control} title="Copiar selección" aria-label="Copiar selección" onMouseDown={(e) => e.preventDefault()} onClick={copySelection} disabled={status !== "ready" && status !== "closed"}>
          {copy === "Copiado" ? <Check size={15} className="text-emerald-300" /> : <Copy size={15} />}
        </button>
        <span className="w-14 shrink-0 pr-1 text-right font-mono text-[11px] tabular-nums text-zinc-400">{status === "ready" && since ? clock(Math.max(0, now - since)) : "–:––"}</span>
      </div>

      {stepUp && (
        <Overlay>
          <form
            className="grid w-72 max-w-full gap-3"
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
            <p className="text-xs text-zinc-400">Abrir una terminal es una acción sensible. Valdrá 15 minutos.</p>
            <TokenInput value={code} onChange={setCode} />
            {message && <p className="text-xs text-destructive">{message}</p>}
            <Button type="submit">Confirmar</Button>
          </form>
        </Overlay>
      )}

      {confirm && (
        <Overlay>
          <div className="grid w-96 max-w-full gap-3">
            <p className="flex items-center gap-2 text-sm font-medium text-warning">
              <AlertTriangle className="size-4" /> Comando peligroso
            </p>
            <p className="text-xs text-zinc-400">{confirm.why}</p>
            <pre className="overflow-x-auto rounded-md bg-black/40 p-2 font-mono text-xs text-sky-300">{confirm.command}</pre>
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
  return <div className="absolute inset-0 z-10 grid place-items-center bg-[#101218]/85 p-3 backdrop-blur-sm">{<div className="max-w-full rounded-xl border border-white/10 bg-[#171a22] p-4 text-zinc-200 shadow-2xl">{children}</div>}</div>;
}
