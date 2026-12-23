"use client";
import { FormError } from "@/components/ui/form-error";
import { PhoneInput } from "@/components/arc/phone-input/phone-input";
import { useActionState, useMemo, useState } from "react";
import { CalendarCheck, ChevronLeft, ChevronRight, Clock, MapPin, Video } from "lucide-react";
import { bookSlot, type BookState } from "@/lib/actions/booking";
import { Field, Input, Textarea } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit";
import { Button } from "@/components/ui/button";

const TZ = "America/Santo_Domingo";
const DOW = ["L", "M", "X", "J", "V", "S", "D"];

export function BookingPicker({ slug, name, description, duration, location, meet = false, color, slots, today }: { slug: string; name: string; description: string | null; duration: number; location: string | null; meet?: boolean; color: string; slots: Record<string, string[]>; today: string }) {
  const days = Object.keys(slots).sort();
  const [month, setMonth] = useState((days[0] ?? today).slice(0, 7));
  const [day, setDay] = useState<string | null>(days[0] ?? null);
  const [start, setStart] = useState<string | null>(null);
  const [state, action] = useActionState<BookState, FormData>(bookSlot, undefined);

  const grid = useMemo(() => {
    const [y, m] = month.split("-").map(Number);
    const first = new Date(Date.UTC(y, m - 1, 1));
    const lead = (first.getUTCDay() + 6) % 7;
    const count = new Date(Date.UTC(y, m, 0)).getUTCDate();
    return [...Array(lead).fill(null), ...Array.from({ length: count }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`)] as (string | null)[];
  }, [month]);
  const shift = (n: number) => {
    const [y, m] = month.split("-").map(Number);
    setMonth(new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7));
  };
  const time = (iso: string) => new Date(iso).toLocaleTimeString("es-DO", { timeZone: TZ, hour: "numeric", minute: "2-digit" });
  const longDay = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("es-DO", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });

  if (state?.ok)
    return (
      <div className="grid place-items-center gap-3 py-16 text-center">
        <CalendarCheck className="size-10 text-success" />
        <h2 className="text-lg font-semibold">¡Cita confirmada!</h2>
        <p className="text-sm text-muted-foreground">{state.when}. Te enviamos la confirmación por correo.</p>
      </div>
    );

  return (
    <div className="grid gap-6 md:grid-cols-[16rem_1fr]">
      <aside className="grid content-start gap-2 border-border md:border-r md:pr-6">
        <span className="h-1.5 w-10 rounded-full" style={{ background: color }} />
        <h1 className="text-xl font-semibold">{name}</h1>
        <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
          <Clock className="size-4" /> {duration} min
        </p>
        {location && (
          <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
            <MapPin className="size-4" /> {location}
          </p>
        )}
        {meet && (
          <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
            <Video className="size-4" /> Google Meet (el enlace llega por correo)
          </p>
        )}
        {description && <p className="whitespace-pre-line text-sm text-muted-foreground">{description}</p>}
        <p className="text-xs text-muted-foreground">Hora de Santo Domingo (GMT−4)</p>
      </aside>
      {start ? (
        <form action={action} className="grid content-start gap-3">
          <Button variant="ghost" size="sm" type="button" onClick={() => setStart(null)} className="w-fit">
            <ChevronLeft className="size-3.5" /> Cambiar horario
          </Button>
          <p className="text-sm font-medium first-letter:uppercase">
            {longDay(day!)} · {time(start)}
          </p>
          <input type="hidden" name="slug" value={slug} />
          <input type="hidden" name="start" value={start} />
          <input type="text" name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden />
          <Field label="Nombre">
            <Input name="name" required autoComplete="name" />
          </Field>
          <Field label="Correo">
            <Input name="email" type="email" required autoComplete="email" />
          </Field>
          <Field label="Teléfono (opcional)">
            <PhoneInput name="phone" label="Teléfono" hideLabel defaultCountry="DO" preferredCountries={["DO","US","ES"]} />
          </Field>
          <Field label="¿Algo que deba saber?">
            <Textarea name="notes" rows={3} />
          </Field>
          <FormError>{state?.error}</FormError>
          <SubmitButton>Confirmar cita</SubmitButton>
        </form>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[1fr_12rem]">
          <div>
            <div className="mb-3 flex items-center">
              <span className="text-sm font-medium capitalize">{new Date(`${month}-15T12:00:00Z`).toLocaleDateString("es-DO", { month: "long", year: "numeric", timeZone: "UTC" })}</span>
              <Button variant="ghost" size="sm" className="ml-auto" onClick={() => shift(-1)} aria-label="Mes anterior">
                <ChevronLeft />
              </Button>
              <Button variant="ghost" size="sm" onClick={() => shift(1)} aria-label="Mes siguiente">
                <ChevronRight />
              </Button>
            </div>
            <div className="grid grid-cols-7 gap-1 text-center text-xs">
              {DOW.map((d) => (
                <span key={d} className="py-1 text-muted-foreground">
                  {d}
                </span>
              ))}
              {grid.map((d, i) =>
                d ? (
                  <button
                    key={d}
                    type="button"
                    disabled={!slots[d]}
                    onClick={() => setDay(d)}
                    className={`aspect-square rounded-lg text-sm tabular-nums transition ${d === day ? "bg-primary text-primary-foreground" : slots[d] ? "bg-accent font-medium hover:bg-primary/20" : "text-muted-foreground/40"}`}
                  >
                    {Number(d.slice(8))}
                  </button>
                ) : (
                  <span key={`e${i}`} />
                ),
              )}
            </div>
          </div>
          <div className="grid content-start gap-2">
            {day && <p className="text-sm font-medium first-letter:uppercase">{longDay(day)}</p>}
            {(day ? (slots[day] ?? []) : []).map((s) => (
              <Button key={s} variant="outline" onClick={() => setStart(s)}>
                {time(s)}
              </Button>
            ))}
            {!days.length && <p className="text-sm text-muted-foreground">No hay horarios disponibles por ahora.</p>}
          </div>
        </div>
      )}
    </div>
  );
}
