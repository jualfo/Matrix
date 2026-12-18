"use client";
import { useEffect } from "react";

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
  return null;
}
