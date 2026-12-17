import Link from "next/link";

export default function NotFound() {
  return (
    <div className="grid min-h-[60vh] place-items-center text-center">
      <div className="grid gap-2">
        <p className="font-mono text-xs text-muted-foreground">404</p>
        <h1 className="text-lg font-semibold">No encontramos esa página</h1>
        <Link href="/" className="text-sm text-muted-foreground underline-offset-4 hover:underline">
          Volver al inicio
        </Link>
      </div>
    </div>
  );
}
