"use client";
import { useEffect, useSyncExternalStore } from "react";

function watchNetwork(onChange: () => void) {
  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);
  return () => {
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
  };
}

/** Registra el service worker (solo en producción) para que Matrix se pueda instalar como app. */
export function RegisterServiceWorker() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {});
  }, []);
  useEffect(() => {
    // Safari móvil puede ignorar el límite del viewport al pellizcar.
    const preventPinch = (event: Event) => {
      if (window.matchMedia("(pointer: coarse)").matches && event.cancelable) event.preventDefault();
    };
    document.addEventListener("gesturestart", preventPinch, { passive: false });
    return () => document.removeEventListener("gesturestart", preventPinch);
  }, []);
  const online = useSyncExternalStore(watchNetwork, () => navigator.onLine, () => true);
  return online ? null : <div role="status" className="pointer-events-none fixed inset-x-3 bottom-[calc(env(safe-area-inset-bottom)+1rem)] z-50 mx-auto w-fit max-w-[90vw] rounded-xl border bg-popover px-4 py-2 text-center text-sm shadow-lg">Sin conexión · Comprueba la red antes de guardar cambios.</div>;
}
