"use client";
import { useActionState, useState, useTransition } from "react";
import { setInstagramAgent, testInstagram } from "@/lib/actions/instagram";
import { Button } from "@/components/ui/button";
import { SubmitButton } from "@/components/ui/submit";

export function AgentControls({ enabled }: { enabled: boolean }) {
  const [state, action] = useActionState(setInstagramAgent, undefined);
  const [test, setTest] = useState<{ ok: boolean; message: string } | null>(null);
  const [pending, start] = useTransition();
  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap gap-2">
        <form action={action}>
          <input type="hidden" name="enabled" value={String(!enabled)} />
          <SubmitButton variant={enabled ? "outline" : "default"}>{enabled ? "Apagar agente" : "Encender agente"}</SubmitButton>
        </form>
        <Button type="button" variant="outline" loading={pending} onClick={() => start(async () => setTest(await testInstagram()))}>
          Probar conexión
        </Button>
      </div>
      {state?.error && <p role="alert" className="text-xs text-destructive">{state.error}</p>}
      {test && <p role="status" className={`text-xs ${test.ok ? "text-muted-foreground" : "text-destructive"}`}>{test.message}</p>}
    </div>
  );
}
