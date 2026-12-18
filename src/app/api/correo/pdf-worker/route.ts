import { readFile } from "node:fs/promises";
import { join } from "node:path";

export async function GET() {
  const worker = await readFile(join(process.cwd(), "node_modules/pdfjs-dist/build/pdf.worker.min.mjs"));
  return new Response(new Uint8Array(worker), {
    headers: { "Content-Type": "text/javascript", "Cache-Control": "public, max-age=86400" },
  });
}
