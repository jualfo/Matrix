"use client";
import { useEffect, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import * as D from "@radix-ui/react-dialog";
import { OnboardingIllustration, type OnboardingStep } from "@/components/arc/blocks/onboarding-illustration/onboarding-illustration";
import { finishOnboarding } from "@/lib/actions/onboarding";

const STEPS: OnboardingStep[] = [
  { id: "hola", title: "Bienvenido a Matrix", body: "Tu centro de control: proyectos, correo, calendario, facturación, finanzas, servidores y casa en un solo sitio." },
  { id: "conecta", title: "Conecta lo que ya usas", body: "Google, GitHub, GoDaddy, Home Assistant y tus planes de Claude, ChatGPT y Gemini, desde cada módulo." },
  { id: "claude", title: "Trabaja con Claude", body: "Pregunta en IA 360 o deja que Claude use Matrix por ti con su conector: tareas, facturas, DNS, la casa…" },
  { id: "listo", title: "Todo a mano", body: "Pulsa ⌘K (o Ctrl+K) para buscar o ejecutar cualquier cosa. En el teléfono, el menú se despliega por módulo." },
];
const DONE: OnboardingStep = { id: "fin", title: "Listo para empezar", body: "Puedes repetir este recorrido cuando quieras desde Ajustes." };
const LABELS = {
  skip: "Saltar",
  back: "Atrás",
  next: "Siguiente",
  start: "Empezar",
  replay: "Repetir",
  region: "Bienvenida a Matrix",
  steps: "Pasos de la bienvenida",
  complete: "Bienvenida completada",
  step: (n: number, of: number) => `Paso ${n} de ${of}`,
};

/** Recorrido de bienvenida: sale solo la primera vez y cuando se abre con ?bienvenida=1 (Ajustes › Repetir). */
export function OnboardingGate({ pending }: { pending: boolean }) {
  const search = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const asked = search.get("bienvenida") === "1";
  const [open, setOpen] = useState(pending || asked);
  const [prevAsked, setPrevAsked] = useState(asked);
  if (asked !== prevAsked) {
    setPrevAsked(asked);
    if (asked) setOpen(true);
  }
  useEffect(() => {
    if (!asked) return;
    // Quita el parámetro para que recargar no lo vuelva a abrir.
    const q = new URLSearchParams(search.toString());
    q.delete("bienvenida");
    router.replace(q.size ? `${pathname}?${q}` : pathname, { scroll: false });
  }, [asked, search, pathname, router]);

  const close = () => {
    setOpen(false);
    if (pending) void finishOnboarding();
  };

  return (
    <D.Root open={open} onOpenChange={(o) => !o && close()}>
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm data-[state=open]:animate-in data-[state=open]:fade-in-0" />
        <D.Content className="fixed left-1/2 top-1/2 z-50 w-[min(28rem,calc(100vw-1.5rem))] -translate-x-1/2 -translate-y-1/2 outline-none" aria-describedby={undefined}>
          <D.Title className="sr-only">Bienvenida a Matrix</D.Title>
          <OnboardingIllustration steps={STEPS} finished={DONE} labels={LABELS} onSkip={close} onComplete={() => setTimeout(close, 1400)} />
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}
