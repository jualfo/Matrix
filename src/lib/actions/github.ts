"use server";
import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { authorize } from "@/lib/auth";
import { recordActivity } from "@/lib/activity";
import { githubFor, GithubError } from "@/lib/github";
import type { ActionState } from "./result";

const full = z.string().regex(/^[\w.-]+\/[\w.-]+$/);

export async function dispatchWorkflow(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { user } = await authorize("github.use");
  const data = z.object({ repo: full, workflowId: z.coerce.number(), ref: z.string().min(1) }).parse(Object.fromEntries(form));
  const gh = await githubFor(user.id);
  if (!gh) return { error: "Conecta GitHub primero." };
  try {
    await gh.dispatch(data.repo, data.workflowId, data.ref);
  } catch (err) {
    const msg = err instanceof GithubError && err.status === 422 ? "Ese workflow no acepta ejecución manual (añade `workflow_dispatch:` a su `on:`)." : err instanceof Error ? err.message : "Error";
    return { error: msg };
  }
  await recordActivity({ actorId: user.id, verb: "github.dispatch", entityType: "project", summary: `Lanzó un workflow en ${data.repo} (${data.ref})` });
  revalidatePath(`/github/${data.repo}`);
  return { ok: true };
}

export async function rerunWorkflow(form: FormData) {
  const { user } = await authorize("github.use");
  const data = z.object({ repo: full, runId: z.coerce.number() }).parse(Object.fromEntries(form));
  const gh = await githubFor(user.id);
  if (!gh) return;
  await gh.rerun(data.repo, data.runId);
  await recordActivity({ actorId: user.id, verb: "github.rerun", entityType: "project", summary: `Repitió la ejecución #${data.runId} en ${data.repo}` });
  revalidatePath(`/github/${data.repo}`);
}

export async function createGithubIssue(_prev: ActionState, form: FormData): Promise<ActionState> {
  const { user } = await authorize("github.use");
  const data = z
    .object({ repo: full, title: z.string().trim().min(1).max(250), body: z.string().max(20000).default(""), taskId: z.string().optional() })
    .parse(Object.fromEntries(form));
  const gh = await githubFor(user.id);
  if (!gh) return { error: "Conecta GitHub primero." };
  try {
    const issue = await gh.createIssue(data.repo, data.title, data.body);
    if (data.taskId) {
      const [task] = await db().select().from(schema.tasks).where(eq(schema.tasks.id, data.taskId)).limit(1);
      if (task)
        await db()
          .update(schema.tasks)
          .set({ description: `${task.description ?? ""}\n\nIssue: ${issue.html_url}`.trim() })
          .where(eq(schema.tasks.id, task.id));
    }
    await recordActivity({ actorId: user.id, verb: "github.issue", entityType: "project", summary: `Creó la issue #${issue.number} en ${data.repo}` });
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Error" };
  }
  revalidatePath(`/github/${data.repo}`);
  return { ok: true };
}

export async function linkRepoToProject(form: FormData) {
  const { user } = await authorize("projects.edit");
  const data = z.object({ repo: full, projectId: z.string().min(1) }).parse(Object.fromEntries(form));
  await db().update(schema.projects).set({ repo: data.repo }).where(eq(schema.projects.id, data.projectId));
  await recordActivity({ actorId: user.id, verb: "project.repo", entityType: "project", projectId: data.projectId, summary: `Vinculó el repo ${data.repo}` });
  revalidatePath("/", "layout");
}
