"use client";
import { Checkbox } from "@/components/ui/checkbox";
import { FormError } from "@/components/ui/form-error";
import { ColorField } from "@/components/ui/color";
import { useActionState, useState } from "react";
import { Plus, X } from "lucide-react";
import { saveBookingType } from "@/lib/actions/booking";
import type { ActionState } from "@/lib/actions/result";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit";
import { Button } from "@/components/ui/button";

const DAYS = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"];
type Win = { day: number; start: string; end: string };
type T = { id: string; name: string; slug: string; description: string | null; durationMin: number; bufferMin: number; minNoticeHours: number; maxDaysAhead: number; location: string | null; color: string; integrationId: string | null; meet: boolean; availability: Win[] };

const DEFAULT: Win[] = [0, 1, 2, 3, 4].map((day) => ({ day, start: "09:00", end: "17:00" }));

export function BookingTypeForm({ type, calendars, onDone }: { type?: T; calendars: { id: string; account: string }[]; onDone?: () => void }) {
  const [state, action] = useActionState<ActionState, FormData>(async (p, f) => {
    const r = await saveBookingType(p, f);
    if (r?.ok) onDone?.();
    return r;
  }, undefined);
  const [wins, setWins] = useState<Win[]>(type?.availability ?? DEFAULT);
  const set = (i: number, patch: Partial<Win>) => setWins((w) => w.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  return (
    <form action={action} className="grid gap-3">
      {type && <input type="hidden" name="id" value={type.id} />}
      <input type="hidden" name="availability" value={JSON.stringify(wins)} />
      <div className="grid gap-3 grid-cols-[repeat(auto-fit,minmax(min(100%,11rem),1fr))]">
        <Field label="Nombre">
          <Input name="name" defaultValue={type?.name} required placeholder="Reunión de 30 minutos" />
        </Field>
        <Field label="Dirección /r/…">
          <Input name="slug" defaultValue={type?.slug} placeholder="reunion" />
        </Field>
        <ColorField initial={type?.color ?? "#22c55e"} />
      </div>
      <div className="grid gap-3 sm:grid-cols-4">
        <Field label="Duración (min)">
          <Input name="durationMin" type="number" min={10} defaultValue={type?.durationMin ?? 30} />
        </Field>
        <Field label="Margen entre citas">
          <Input name="bufferMin" type="number" min={0} defaultValue={type?.bufferMin ?? 10} />
        </Field>
        <Field label="Aviso mínimo (h)">
          <Input name="minNoticeHours" type="number" min={0} defaultValue={type?.minNoticeHours ?? 4} />
        </Field>
        <Field label="Hasta (días)">
          <Input name="maxDaysAhead" type="number" min={1} defaultValue={type?.maxDaysAhead ?? 30} />
        </Field>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Lugar o enlace">
          <Input name="location" defaultValue={type?.location ?? ""} placeholder="Dirección u otro enlace (opcional si usas Meet)" />
        </Field>
        <Field label="Calendario de Google" hint="Lee tus huecos ocupados y crea la cita con invitación">
          <Select name="integrationId" defaultValue={type?.integrationId ?? calendars[0]?.id ?? ""}>
            <option value="">Solo calendario de Matrix</option>
            {calendars.map((c) => (
              <option key={c.id} value={c.id}>
                {c.account}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <Checkbox name="meet" defaultChecked={type?.meet ?? true}>
        Crear un enlace de Google Meet para cada cita (se envía al cliente y queda en tu Google Calendar)
      </Checkbox>
      <Field label="Descripción">
        <Textarea name="description" defaultValue={type?.description ?? ""} rows={2} />
      </Field>
      <div className="grid gap-2">
        <span className="text-xs font-medium">Disponibilidad semanal</span>
        {wins.map((w, i) => (
          <div key={i} className="flex items-center gap-2">
            <Select value={w.day} onChange={(e) => set(i, { day: Number(e.target.value) })} className="w-36">
              {DAYS.map((d, j) => (
                <option key={d} value={j}>
                  {d}
                </option>
              ))}
            </Select>
            <Input type="time" value={w.start} onChange={(e) => set(i, { start: e.target.value })} className="w-28" />
            <span className="text-xs text-muted-foreground">a</span>
            <Input type="time" value={w.end} onChange={(e) => set(i, { end: e.target.value })} className="w-28" />
            <Button type="button" size="sm" variant="ghost" onClick={() => setWins((x) => x.filter((_, j) => j !== i))} aria-label="Quitar franja">
              <X />
            </Button>
          </div>
        ))}
        <Button type="button" size="sm" variant="outline" className="w-fit" onClick={() => setWins((x) => [...x, { day: 0, start: "09:00", end: "12:00" }])}>
          <Plus /> Franja
        </Button>
      </div>
      <FormError>{state?.error}</FormError>
      {state?.ok && !type && <p className="text-xs text-success">Guardado.</p>}
      <div className="flex justify-end">
        <SubmitButton>{type ? "Guardar cambios" : "Crear tipo de cita"}</SubmitButton>
      </div>
    </form>
  );
}
