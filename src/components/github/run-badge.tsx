import { CheckCircle2, CircleDashed, Loader2, XCircle } from "lucide-react";
import type { GhRun } from "@/lib/github";

export function RunBadge({ run }: { run: Pick<GhRun, "status" | "conclusion"> }) {
  if (run.status !== "completed") return <Loader2 className="size-4 animate-spin text-warning" aria-label="En curso" />;
  if (run.conclusion === "success") return <CheckCircle2 className="size-4 text-success" aria-label="Correcto" />;
  if (run.conclusion === "failure" || run.conclusion === "timed_out") return <XCircle className="size-4 text-destructive" aria-label="Falló" />;
  return <CircleDashed className="size-4 text-muted-foreground" aria-label={run.conclusion ?? ""} />;
}
