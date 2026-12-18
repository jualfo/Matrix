"use client";
import { useRef, useState, type ReactNode } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

function CodeBlock({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLPreElement>(null);
  const [status, setStatus] = useState("Copiar");
  return <div className="my-3 min-w-0 overflow-hidden rounded-xl border bg-muted/40">
    <div className="flex items-center justify-between border-b px-3 py-1 text-xs text-muted-foreground">Código
      <button type="button" className="rounded-lg p-2 hover:bg-accent" onClick={async () => {
        try { await navigator.clipboard.writeText(ref.current?.textContent ?? ""); setStatus("Copiado"); }
        catch { setStatus("Selecciona el código"); }
        setTimeout(() => setStatus("Copiar"), 1800);
      }}>{status}</button>
    </div>
    <pre ref={ref} className="overflow-x-auto p-3">{children}</pre>
  </div>;
}

export function Markdown({ text }: { text: string }) {
  return (
    <div className="prose-matrix min-w-0 [overflow-wrap:anywhere] text-[14px] leading-relaxed">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          a: ({ href, children }) => (
            <a href={href} target="_blank" rel="noreferrer" className="text-sky-400 underline">
              {children}
            </a>
          ),
          code: ({ className, children }) =>
            className ? (
              <code className={`${className} block font-mono text-[12.5px]`}>{children}</code>
            ) : (
              <code className="rounded bg-muted px-1 py-0.5 font-mono text-[12.5px]">{children}</code>
            ),
          pre: ({ children }) => <CodeBlock>{children}</CodeBlock>,
          table: ({ children }) => (
            <div className="my-2 overflow-x-auto">
              <table className="w-full border-collapse text-[13px]">{children}</table>
            </div>
          ),
          th: ({ children }) => <th className="border border-border bg-muted/50 px-2 py-1 text-left font-medium">{children}</th>,
          td: ({ children }) => <td className="border border-border px-2 py-1 align-top">{children}</td>,
          ul: ({ children }) => <ul className="my-2 ml-5 list-disc space-y-1">{children}</ul>,
          ol: ({ children }) => <ol className="my-2 ml-5 list-decimal space-y-1">{children}</ol>,
          h1: ({ children }) => <h3 className="mb-1 mt-3 text-base font-semibold">{children}</h3>,
          h2: ({ children }) => <h3 className="mb-1 mt-3 text-base font-semibold">{children}</h3>,
          h3: ({ children }) => <h4 className="mb-1 mt-3 font-semibold">{children}</h4>,
          p: ({ children }) => <p className="my-2">{children}</p>,
          blockquote: ({ children }) => <blockquote className="my-2 border-l-2 border-border pl-3 text-muted-foreground">{children}</blockquote>,
        }}
      >
        {text}
      </ReactMarkdown>
    </div>
  );
}
