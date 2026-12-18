import "server-only";
import { createHash } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { env } from "@/lib/env";

/** Raíz fuera de /public: los archivos solo se sirven por /api/archivos con sesión. */
export function filesRoot() {
  return path.resolve(env().MATRIX_FILES_DIR);
}

function full(key: string) {
  const root = filesRoot();
  const p = path.resolve(root, key);
  if (!p.startsWith(root + path.sep)) throw new Error("Ruta no válida");
  return p;
}

export async function storeFile(key: string, data: Buffer) {
  const p = full(key);
  await mkdir(path.dirname(p), { recursive: true });
  await writeFile(p, data, { mode: 0o640 });
  return createHash("sha256").update(data).digest("hex");
}

export const readStored = (key: string) => readFile(full(key));
export const removeStored = (key: string) => rm(full(key), { force: true });

export function cleanFolder(v: string) {
  return v
    .split("/")
    .map((s) => s.trim().replace(/[^\p{L}\p{N} ._-]/gu, "").slice(0, 60))
    .filter((s) => s && s !== "." && s !== "..")
    .join("/")
    .slice(0, 200);
}

export function cleanName(v: string) {
  return v.replace(/[/\\\0]/g, "_").replace(/^\.+/, "").trim().slice(0, 255) || "archivo";
}

const TEXT_EXT = /\.(txt|md|json|ya?ml|xml|csv|tsv|log|env\.example|ini|toml|conf|sql|sh|bash|zsh|py|rb|php|js|jsx|ts|tsx|mjs|cjs|css|scss|html?|vue|svelte|go|rs|java|kt|swift|c|h|cpp|cs|dart)$/i;
export function previewKind(name: string, mime: string): "image" | "pdf" | "text" | "video" | "audio" | null {
  if (mime.startsWith("image/") && mime !== "image/svg+xml") return "image";
  if (mime === "application/pdf") return "pdf";
  if (mime.startsWith("video/")) return "video";
  if (mime.startsWith("audio/")) return "audio";
  if (mime.startsWith("text/") || mime === "application/json" || TEXT_EXT.test(name)) return "text";
  return null;
}
