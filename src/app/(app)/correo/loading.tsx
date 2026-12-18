/** Esqueleto inmediato mientras Gmail responde: el clic se nota al momento. */
export default function MailLoading() {
  return (
    <div className="flex h-full min-h-[60vh] gap-4 p-4" aria-busy="true" aria-label="Cargando correo">
      <div className="hidden w-56 shrink-0 flex-col gap-2 md:flex">
        <div className="h-10 w-32 animate-pulse rounded-2xl bg-muted" />
        {Array.from({ length: 9 }, (_, i) => (
          <div key={i} className="h-7 animate-pulse rounded-full bg-muted/60" />
        ))}
      </div>
      <div className="flex flex-1 flex-col gap-2">
        <div className="h-10 animate-pulse rounded-xl bg-muted/70" />
        <div className="flex gap-2">
          {Array.from({ length: 5 }, (_, i) => (
            <div key={i} className="h-12 flex-1 animate-pulse rounded-lg bg-muted/50" />
          ))}
        </div>
        {Array.from({ length: 12 }, (_, i) => (
          <div key={i} className="h-9 animate-pulse rounded-md bg-muted/40" style={{ opacity: 1 - i * 0.06 }} />
        ))}
      </div>
    </div>
  );
}
