import * as React from "react";
import arc from "@/components/arc/sortable-data-table/sortable-data-table.module.css";
import { cn } from "@/lib/utils";

/** Tabla con el marco, las filas y la tipografía de la tabla de datos de Arc (para tablas de servidor sin ordenar). */
export function DataTable({ className, frameClassName, children, minWidth, ...props }: React.ComponentProps<"table"> & { minWidth?: number; frameClassName?: string }) {
  return (
    <div className={cn(arc.wrapper, frameClassName)}>
      <div className={arc.scroller}>
        <table className={cn(arc.table, className)} style={{ minWidth: minWidth ?? 0 }} {...props}>
          {children}
        </table>
      </div>
    </div>
  );
}
