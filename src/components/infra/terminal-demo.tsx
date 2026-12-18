"use client";

import { useEffect, useRef, useState } from "react";
import { useReducedMotion } from "motion/react";
import { Check, Copy, LoaderCircle, Pause, Play, RotateCcw, SquareTerminal } from "lucide-react";

const steps = [
  { command: "uptime -p", result: "up 8 days, 3 hours" },
  { command: "df -h --output=size,used,avail /", result: " Size  Used  Avail\n  80G   24G    56G" },
  { command: "systemctl is-active nginx", result: "active" },
].map(step => {
  let time = 0;
  const ticks = Array.from(step.command, (char, i) =>
    time += char === " " ? 120 : 43 + (i * 17 % 42));
  return { ...step, ticks, typed: time, duration: time + 1500 };
});
const total = steps.reduce((sum, step) => sum + step.duration, 0);
const clock = (ms: number) => "0:" + String(Math.floor(ms / 1000)).padStart(2, "0");
const control = "grid size-9 shrink-0 place-items-center rounded-lg hover:bg-white/10 focus-visible:outline-2";

export function TerminalDemo() {
  const box = useRef<HTMLElement>(null);
  const reduce = useReducedMotion();
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [visible, setVisible] = useState(false);
  const [copy, setCopy] = useState("");
  const current = reduce ? total : time;
  const done = current >= total;

  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting));
    observer.observe(box.current!);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    if (!playing || done || !visible) return;
    const id = window.setInterval(() => {
      if (!document.hidden) setTime(t => Math.min(t + 40, total));
    }, 40);
    return () => clearInterval(id);
  }, [playing, done, visible]);
  useEffect(() => {
    if (!copy) return;
    const id = window.setTimeout(() => setCopy(""), 2400);
    return () => clearTimeout(id);
  }, [copy]);

  return (
    <section ref={box} aria-label="Demostración de terminal" className="mt-5 min-w-0 overflow-hidden rounded-xl border border-white/10 bg-[#101218] text-zinc-200 shadow-sm">
      <div className="flex items-center gap-2 border-b border-white/10 px-3 py-1 text-xs">
        <SquareTerminal size={16} className="text-emerald-300" />
        <span className="font-medium">Simulación · Linux</span>
        <span role="status" className="ml-auto text-zinc-400">{copy}</span>
        <button className={control} title="Copiar comandos" aria-label="Copiar comandos" onClick={async () => {
          try {
            await navigator.clipboard.writeText(steps.map(s => s.command).join("\n"));
            setCopy("Copiado");
          } catch { setCopy("No se pudo copiar"); }
        }}>{copy === "Copiado" ? <Check size={16} /> : <Copy size={16} />}</button>
      </div>
      <div className="relative p-4 font-mono text-xs leading-5 sm:text-sm">
        <div className="sr-only">{steps.map(s => <p key={s.command}>{s.command} · {s.result}</p>)}</div>
        {steps.map((step, i) => {
          const elapsed = current - steps.slice(0, i).reduce((sum, s) => sum + s.duration, 0);
          const count = step.ticks.filter(t => t <= elapsed).length;
          const text = step.command.slice(0, count);
          const [binary] = step.command.split(" ");
          const waiting = elapsed >= step.typed && elapsed < step.typed + 850;
          return (
            <div key={step.command} aria-hidden className="mb-3 last:mb-0">
              <div className="relative whitespace-pre-wrap wrap-anywhere">
                <span className="invisible">$ {step.command} </span>
                {elapsed >= 0 && <div className="absolute inset-0">
                  <span className="text-emerald-300">$ </span>
                  <span className="text-sky-300">{text.slice(0, binary.length)}</span>{text.slice(binary.length)}
                  {elapsed < step.typed && <span className="inline-block h-4 w-1.5 bg-emerald-300 align-middle" />}
                </div>}
              </div>
              <div className="relative whitespace-pre-wrap text-zinc-400">
                <span className={elapsed < step.typed + 850 ? "invisible" : ""}>{step.result}</span>
                {waiting && <div className="absolute inset-0 flex items-center gap-2">
                  <LoaderCircle size={13} className={playing ? "animate-spin" : ""} />
                  <div className="h-1 w-28 rounded bg-white/10"><div className="h-full rounded bg-emerald-300" style={{ width: `${100 * (elapsed - step.typed) / 850}%` }} /></div>
                </div>}
              </div>
            </div>
          );
        })}
      </div>
      {!reduce && <div className="flex items-center gap-2 border-t border-white/10 px-2 py-1">
        <button className={control} aria-label={done ? "Repetir" : playing ? "Pausar" : "Reproducir"} onClick={() => {
          if (done) setTime(0);
          setPlaying(done || !playing);
        }}>{done ? <RotateCcw size={15} /> : playing ? <Pause size={15} /> : <Play size={15} />}</button>
        <input type="range" min={0} max={total} value={time} aria-label="Posición de la demostración" aria-valuetext={clock(time)}
          onChange={e => { setPlaying(false); setTime(Number(e.target.value)); }} className="min-w-0 flex-1 accent-emerald-300" />
        <span className="pr-2 font-mono text-[11px] text-zinc-400">{clock(time)} / {clock(total)}</span>
      </div>}
    </section>
  );
}
