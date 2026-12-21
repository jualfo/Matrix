/* Types, and options for the reply draft. */
import type { ReactNode } from "react";

export type ReplyDraftTone = "friendly" | "concise" | "formal";
export type ReplyDraftLength = "short" | "medium" | "long";

export interface ReplyDraftMessage {
  from: { name: string; email: string; avatar?: string };
  /** Shown after "to", for example "me" or "sales@halden.io". */
  to?: string;
  subject: string;
  /** Plain text. Blank lines separate paragraphs. */
  body: string;
  /** Preformatted time, for example "9:14 AM". */
  receivedAt: string;
}

export interface ReplyDraftSuggestion {
  id: string;
  /** Short chip label, for example "Thursday works". */
  label: string;
}

export interface ReplyDraftModel {
  name: string;
  /** A 16px mark. Defaults to the Claude mark. */
  mark?: ReactNode;
}

export interface ReplyDraftRequest {
  message: ReplyDraftMessage;
  tone: ReplyDraftTone;
  length: ReplyDraftLength;
  /** The quick reply that steers the draft, if one is selected. */
  suggestion?: ReplyDraftSuggestion;
  /** "draft" streams a fresh reply, "rewrite" restyles the current one for a new tone or length. */
  mode: "draft" | "rewrite";
  /** The current draft text, including the reader's edits, when rewriting. */
  previous?: string;
  signal: AbortSignal;
}

/** Return the whole draft, or stream it as text chunks. Throw to show the error state. */
export type ReplyDraftGenerate = (request: ReplyDraftRequest) => Promise<string> | AsyncIterable<string>;

export const replyDraftTones: { value: ReplyDraftTone; label: string }[] = [
  { value: "friendly", label: "Cercano" },
  { value: "concise", label: "Conciso" },
  { value: "formal", label: "Formal" },
];

export const replyDraftLengths: { value: ReplyDraftLength; label: string }[] = [
  { value: "short", label: "Corta" },
  { value: "medium", label: "Media" },
  { value: "long", label: "Larga" },
];

const wait = (ms: number, signal: AbortSignal) => new Promise<void>((resolve, reject) => {
  if (signal.aborted) { reject(signal.reason); return; }
  const timer = setTimeout(() => { signal.removeEventListener("abort", stop); resolve(); }, ms);
  const stop = () => { clearTimeout(timer); reject(signal.reason); };
  signal.addEventListener("abort", stop, { once: true });
});

/** Splits text into chunks of 3 to 8 words, keeping whitespace and line breaks attached. */
export function chunkText(text: string) {
  const tokens = text.match(/\S+\s*/g) ?? [];
  const chunks: string[] = [];
  let index = 0, step = 0;
  while (index < tokens.length) {
    const size = 3 + ((step * 7 + 3) % 6);
    chunks.push(tokens.slice(index, index + size).join(""));
    index += size;
    step += 1;
  }
  const lead = text.match(/^\s*/)?.[0] ?? "";
  if (lead && chunks.length) chunks[0] = lead + chunks[0];
  return chunks;
}

/** Streams any finished text in chunks every 34ms, so a Promise-based generator reads like a live stream. */
export async function* streamText(text: string, signal: AbortSignal, tick = 34): AsyncGenerator<string> {
  for (const chunk of chunkText(text)) {
    await wait(tick, signal);
    yield chunk;
  }
}
