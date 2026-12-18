"use client";
import { FormError } from "@/components/ui/form-error";
import { useActionState } from "react";
import { Rocket } from "lucide-react";
import { dispatchWorkflow } from "@/lib/actions/github";
import { Select } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit";

export function DispatchForm({ repo, workflows, branches, defaultBranch }: { repo: string; workflows: { id: number; name: string }[]; branches: string[]; defaultBranch: string }) {
  const [state, action] = useActionState(dispatchWorkflow, undefined);
  if (!workflows.length) return <p className="text-xs text-muted-foreground">Este repo no tiene workflows de GitHub Actions.</p>;
  return (
    <form action={action} className="grid gap-2">
      <input type="hidden" name="repo" value={repo} />
      <div className="flex flex-wrap gap-2">
        <Select name="workflowId" className="w-auto flex-1">
          {workflows.map((w) => (
            <option key={w.id} value={w.id}>
              {w.name}
            </option>
          ))}
        </Select>
        <Select name="ref" defaultValue={defaultBranch} className="w-40">
          {branches.map((b) => (
            <option key={b}>{b}</option>
          ))}
        </Select>
        <SubmitButton size="default">
          <Rocket /> Ejecutar
        </SubmitButton>
      </div>
      <FormError>{state?.error}</FormError>
      {state?.ok && <p className="text-xs text-success">Lanzado. Aparecerá en la lista en unos segundos.</p>}
    </form>
  );
}
