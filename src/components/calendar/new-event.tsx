"use client";
import { FormError } from "@/components/ui/form-error";
import { EventPeriod } from "@/components/ui/period";
import { useActionState, useState } from "react";
import { Plus } from "lucide-react";
import { createEvent } from "@/lib/actions/calendar";
import type { ActionState } from "@/lib/actions/result";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit";
import { Checkbox } from "@/components/ui/checkbox";

export function NewEvent({
  day,
  calendars,
  projects,
  projectId,
}: {
  day: string;
  calendars: { id: string; account: string }[];
  projects: { id: string; name: string }[];
  projectId?: string;
}) {
  const [open, setOpen] = useState(false);
  const [allDay, setAllDay] = useState(false);
  const [state, action] = useActionState(async (prev: ActionState, fd: FormData) => {
    const r = await createEvent(prev, fd);
    if (r?.ok) setOpen(false);
    return r;
  }, undefined);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>
          <Plus /> Evento
        </Button>
      </DialogTrigger>
      <DialogContent title="Nuevo evento">
        <form action={action} className="grid gap-4">
          <Field label="Título">
            <Input name="title" required autoFocus />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <EventPeriod start={day} end={day} />
            {!allDay && (
              <>
                <Field label="Desde">
                  <Input type="time" name="start" defaultValue="09:00" />
                </Field>
                <Field label="Hasta">
                  <Input type="time" name="end" defaultValue="10:00" />
                </Field>
              </>
            )}
          </div>
          <label className="flex items-center gap-2 text-xs text-muted-foreground">
            <Checkbox name="allDay" checked={allDay} onChange={(e) => setAllDay(e.target.checked)} /> Todo el día
          </label>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Guardar en">
              <Select name="target" defaultValue={calendars[0]?.id ?? "matrix"}>
                {calendars.map((c) => (
                  <option key={c.id} value={c.id}>
                    Google · {c.account}
                  </option>
                ))}
                <option value="matrix">Solo en Matrix</option>
              </Select>
            </Field>
            <Field label="Proyecto">
              <Select name="projectId" defaultValue={projectId ?? ""}>
                <option value="">Ninguno</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <Field label="Lugar o enlace">
            <Input name="location" />
          </Field>
          <Field label="Notas">
            <Textarea name="notes" rows={2} />
          </Field>
          <FormError>{state?.error}</FormError>
          <div className="flex justify-end">
            <SubmitButton>Guardar</SubmitButton>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
