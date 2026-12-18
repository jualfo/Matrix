"use client";
import { FormError } from "@/components/ui/form-error";
import { useActionState, useState } from "react";
import type { ActionState } from "@/lib/actions/result";
import { savePrompt } from "@/lib/actions/ai";
import { Field, Input, Textarea } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit";

export function PromptForm({ prompt }: { prompt?: { id: string; title: string; body: string } }) {
  const [round, setRound] = useState(0);
  const [state, action] = useActionState(async (p: ActionState, fd: FormData) => {
    const r = await savePrompt(p, fd);
    if (r?.ok && !prompt) setRound((n) => n + 1);
    return r;
  }, undefined);
  return (
    <form action={action} className="grid gap-3" key={round}>
      {prompt && <input type="hidden" name="id" value={prompt.id} />}
      <Field label="Título">
        <Input name="title" defaultValue={prompt?.title} required />
      </Field>
      <Field label="Prompt">
        <Textarea name="body" defaultValue={prompt?.body} rows={prompt ? 4 : 6} required />
      </Field>
      <FormError>{state?.error}</FormError>
      <div className="flex justify-end">
        <SubmitButton size="sm">{prompt ? "Guardar" : "Añadir prompt"}</SubmitButton>
      </div>
    </form>
  );
}
