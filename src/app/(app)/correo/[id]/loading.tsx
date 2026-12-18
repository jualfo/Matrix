export default function MessageLoading() {
  return (
    <div className="grid gap-3 p-6" aria-busy="true" aria-label="Abriendo correo">
      <div className="h-7 w-2/3 animate-pulse rounded bg-muted" />
      <div className="h-4 w-1/3 animate-pulse rounded bg-muted/70" />
      {Array.from({ length: 8 }, (_, i) => (
        <div key={i} className="h-4 animate-pulse rounded bg-muted/40" style={{ width: `${90 - i * 6}%` }} />
      ))}
    </div>
  );
}
