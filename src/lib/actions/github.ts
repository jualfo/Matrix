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

/** Notas de versión en español, escritas por la IA (suscripción del usuario) a partir de los commits desde la última release. */
export async function aiReleaseNotes(repo: string, days?: number): Promise<{ markdown?: string; count?: number; since?: string; error?: string }> {
  const { user } = await authorize("github.use");
  const name = full.parse(repo);
  const gh = await githubFor(user.id);
  if (!gh) return { error: "Conecta GitHub primero." };
  try {
    const releases = await gh.releases(name).catch(() => []);
    const last = releases.find((r) => !r.draft);
    const since = days ? new Date(Date.now() - days * 86_400_000).toISOString() : (last?.published_at ?? new Date(Date.now() - 14 * 86_400_000).toISOString());
    const commits = (await gh.commitsSince(name, since)).filter((c) => !/^merge /i.test(c.commit.message));
    if (!commits.length) return { error: "No hay commits nuevos en ese periodo.", count: 0, since };
    const { askAi } = await import("@/lib/ai/oneshot");
    const list = commits.map((c) => `- ${c.commit.message.split("\n")[0]}`).join("\n");
    const { text } = await askAi(
      `Repositorio: ${name}\nDesde: ${since.slice(0, 10)}${last && !days ? ` (última release: ${last.tag_name})` : ""}\n\nCommits (${commits.length}):\n${list}`,
      "Escribes notas de versión para clientes y para el equipo, en español de República Dominicana, claras y sin jerga innecesaria. " +
        "Formato Markdown: un resumen de 1–2 frases y luego secciones '### Nuevo', '### Mejoras', '### Arreglos' (solo las que apliquen) con viñetas que expliquen el beneficio. " +
        "Agrupa commits relacionados, ignora los triviales (formato, merges, typos) y no inventes nada que no esté en los commits. Responde solo con el Markdown.",
    );
    return { markdown: text.trim(), count: commits.length, since };
  } catch (err) {
    return { error: err instanceof GithubError || err instanceof Error ? err.message : "No se pudieron generar las notas." };
  }
}
