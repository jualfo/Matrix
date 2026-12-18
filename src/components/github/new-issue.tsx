"use client";
import { FormError } from "@/components/ui/form-error";
import { useActionState, useState } from "react";
import { Plus } from "lucide-react";
import { createGithubIssue } from "@/lib/actions/github";
import type { ActionState } from "@/lib/actions/result";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit";

export function NewIssue({ repo }: { repo: string }) {
  const [open, setOpen] = useState(false);
  const [state, action] = useActionState(async (p: ActionState, fd: FormData) => {
    const r = await createGithubIssue(p, fd);
    if (r?.ok) setOpen(false);
    return r;
  }, undefined);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline">
          <Plus /> Issue
        </Button>
      </DialogTrigger>
      <DialogContent title={`Nueva issue en ${repo}`}>
        <form action={action} className="grid gap-3">
          <input type="hidden" name="repo" value={repo} />
          <Field label="Título">
            <Input name="title" required autoFocus />
          </Field>
          <Field label="Descripción">
            <Textarea name="body" rows={6} />
          </Field>
          <FormError>{state?.error}</FormError>
          <div className="flex justify-end">
            <SubmitButton>Crear</SubmitButton>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
