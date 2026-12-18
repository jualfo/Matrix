"use client";
import { useState } from "react";
import { DateRangePicker } from "@/components/arc/date-range-picker/date-range-picker";

function localDay(d: Date) {
  return [d.getFullYear(), String(d.getMonth()+1).padStart(2,"0"), String(d.getDate()).padStart(2,"0")].join("-");
}
export function EventPeriod({ start, end }: { start: string; end: string }) {
  const [range, setRange] = useState({ start: new Date(start + "T12:00:00"), end: new Date((end || start) + "T12:00:00") });
  return (
    <div className="col-span-full min-w-0">
      <DateRangePicker label="Fechas del evento" value={range} onChange={setRange}
        presets={[]} locale="es-DO" weekStartsOn={1} />
      <input type="hidden" name="day" value={localDay(range.start)} />
      <input type="hidden" name="endDay" value={localDay(range.end)} />
    </div>
  );
}
