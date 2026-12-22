import { Alert } from "@/components/arc/alert/alert";

/** Error de formulario: el Alert de Arc en tono «danger». */
export function FormError({ children }: { children: React.ReactNode }) {
  if (!children) return null;
  return (
    <div className="col-span-full min-w-0">
      <Alert tone="danger" title={typeof children === "string" ? children : "Revisa el formulario"}>
        {typeof children === "string" ? null : children}
      </Alert>
    </div>
  );
}
