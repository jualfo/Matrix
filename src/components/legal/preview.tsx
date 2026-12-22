import { blocksOf, boldRuns, BLANK } from "@/lib/legal/template";

function Runs({ text }: { text: string }) {
  return (
    <>
      {boldRuns(text).map((r, i) =>
        r.text.split(BLANK).map((part, j, all) => (
          <span key={`${i}-${j}`}>
            {r.bold ? <strong>{part}</strong> : part}
            {j < all.length - 1 && <mark className="rounded bg-amber-200/70 px-1 text-amber-950">falta</mark>}
          </span>
        )),
      )}
    </>
  );
}

/** El contrato como se verá en el PDF (para el asistente, el detalle y la página de aceptación). */
export function ContractPreview({ body, className = "" }: { body: string; className?: string }) {
  const blocks = blocksOf(body);
  return (
    <article className={`max-h-[78dvh] overflow-y-auto rounded-[var(--radius-panel)] border border-border bg-white p-[var(--space-6)] text-[13.5px] leading-relaxed text-zinc-900 shadow-sm ${className}`}>
      {blocks.map((b, i) => {
        if (b.kind === "title") return <h1 key={i} className="mb-4 text-center text-lg font-bold text-zinc-900"><Runs text={b.text} /></h1>;
        if (b.kind === "heading") return <h2 key={i} className="mb-1.5 mt-4 text-[12px] font-bold uppercase tracking-wide text-zinc-800"><Runs text={b.text} /></h2>;
        if (b.kind === "para") return <p key={i} className="mb-2.5 text-justify"><Runs text={b.text} /></p>;
        return (
          <p key={i} className="mb-1 flex gap-2 pl-2">
            <span className="text-zinc-500">{b.kind === "number" ? `${b.n}.` : "•"}</span>
            <span><Runs text={b.text} /></span>
          </p>
        );
      })}
    </article>
  );
}
