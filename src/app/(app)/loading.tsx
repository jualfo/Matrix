import { Skeleton } from "@/components/arc/skeleton/skeleton";

export default function Loading() {
  return (
    <div className="grid gap-5 p-4" aria-busy="true">
      <Skeleton lines={2} label="Cargando página" />
      <div className="grid gap-3 sm:grid-cols-2">
        {[0, 1, 2, 3].map(i => (
          <div key={i} aria-hidden className="rounded-xl border bg-card p-5">
            <Skeleton avatar lines={3} />
          </div>
        ))}
      </div>
    </div>
  );
}
