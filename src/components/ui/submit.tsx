"use client";
import { useFormStatus } from "react-dom";
import { Loader2 } from "lucide-react";
import { Button } from "./button";

export function SubmitButton({ children, ...props }: React.ComponentProps<typeof Button>) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" {...props} disabled={pending || props.disabled} aria-busy={pending || props["aria-busy"]}>
      {pending && <><Loader2 aria-hidden className="motion-safe:animate-spin motion-reduce:hidden" /><span className="motion-safe:sr-only">Procesando…</span></>}
      {children}
    </Button>
  );
}
