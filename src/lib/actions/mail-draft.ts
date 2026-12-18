"use server";
import { authorize } from "@/lib/auth";
import { mailAccount } from "@/lib/mail";
import { type Draft, draftInput, writeDraft } from "@/lib/mail/drafts";

export async function syncDraft(key: string, revision: string | null, input: Draft | null) {
  const { user } = await authorize();
  const draft = input === null ? null : draftInput.parse(input);
  if (draft) await mailAccount(user.id, draft.accountId);
  return writeDraft(user.id, key, revision, draft);
}
