"use client";
import { useFormStatus } from "react-dom";
import { Button } from "./button";

/** Botón de envío: el Button de Arc con su estado de carga mientras el formulario se envía. */
export function SubmitButton({ children, ...props }: React.ComponentProps<typeof Button>) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" {...props} loading={pending || props.loading} disabled={props.disabled}>
      {children}
      {pending && <span className="sr-only"> · Procesando</span>}
    </Button>
  );
}
