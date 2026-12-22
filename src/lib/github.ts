import "server-only";
import { githubToken } from "@/lib/integrations";

export class GithubError extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
}

export type GhRepo = {
  id: number;
  full_name: string;
  name: string;
  owner: { login: string; avatar_url: string };
  private: boolean;
  description: string | null;
  html_url: string;
  default_branch: string;
  language: string | null;
  stargazers_count: number;
  open_issues_count: number;
  pushed_at: string;
  archived: boolean;
  fork: boolean;
  homepage: string | null;
};
export type GhCommit = { sha: string; html_url: string; commit: { message: string; author: { name: string; date: string } }; author: { login: string; avatar_url: string } | null };
export type GhIssue = {
  id: number;
  number: number;
  title: string;
  html_url: string;
  state: string;
  user: { login: string; avatar_url: string };
  labels: { name: string; color: string }[];
  created_at: string;
  updated_at: string;
  repository_url: string;
  pull_request?: { url: string; merged_at?: string | null };
  draft?: boolean;
  comments: number;
};
export type GhRun = {
  id: number;
  name: string;
  display_title: string;
  status: string;
  conclusion: string | null;
  html_url: string;
  head_branch: string;
  event: string;
  created_at: string;
  run_number: number;
  actor: { login: string } | null;
};
export type GhWorkflow = { id: number; name: string; path: string; state: string };
export type GhRelease = { id: number; tag_name: string; name: string | null; body: string | null; html_url: string; published_at: string; draft: boolean; prerelease: boolean };

export type GhEvent = { id: string; type: string; created_at: string; repo: { name: string }; payload: { size?: number; distinct_size?: number; action?: string; commits?: unknown[] } };

export function github(token: string) {
  async function call<T>(path: string, init?: RequestInit): Promise<T> {
    const res = await fetch(path.startsWith("http") ? path : `https://api.github.com${path}`, {
      ...init,
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
        "User-Agent": "Matrix",
        ...(init?.headers ?? {}),
      },
      cache: "no-store",
    });
    if (!res.ok) {
      let msg = `GitHub ${res.status}`;
      try {
        msg = ((await res.json()) as { message?: string }).message ?? msg;
      } catch {}
      throw new GithubError(msg, res.status);
    }
    return (res.status === 204 ? undefined : await res.json()) as T;
  }
  const repoPath = (full: string) => `/repos/${full.split("/").map(encodeURIComponent).join("/")}`;

  return {
    me: () => call<{ login: string; name: string | null; avatar_url: string }>("/user"),
    repos: () => call<GhRepo[]>("/user/repos?per_page=100&sort=pushed&affiliation=owner,collaborator,organization_member"),
    repo: (full: string) => call<GhRepo>(repoPath(full)),
    commits: (full: string, n = 20, branch?: string) => call<GhCommit[]>(`${repoPath(full)}/commits?per_page=${n}${branch ? `&sha=${encodeURIComponent(branch)}` : ""}`),
    commitsSince: (full: string, since: string, n = 100) => call<GhCommit[]>(`${repoPath(full)}/commits?per_page=${n}&since=${encodeURIComponent(since)}`),
    branches: (full: string) => call<{ name: string; protected: boolean }[]>(`${repoPath(full)}/branches?per_page=50`),
    issues: (full: string, state = "open") => call<GhIssue[]>(`${repoPath(full)}/issues?state=${state}&per_page=30`),
    pulls: (full: string) =>
      call<(Omit<GhIssue, "pull_request"> & { head: { ref: string }; base: { ref: string }; merged_at: string | null })[]>(`${repoPath(full)}/pulls?state=open&per_page=30`),
    search: (q: string) => call<{ total_count: number; items: GhIssue[] }>(`/search/issues?q=${encodeURIComponent(q)}&per_page=50&sort=updated`),
    runs: (full: string, n = 15) => call<{ workflow_runs: GhRun[] }>(`${repoPath(full)}/actions/runs?per_page=${n}`).then((r) => r.workflow_runs),
    workflows: (full: string) => call<{ workflows: GhWorkflow[] }>(`${repoPath(full)}/actions/workflows`).then((r) => r.workflows.filter((w) => w.state === "active")),
    dispatch: (full: string, workflowId: number, ref: string) =>
      call<void>(`${repoPath(full)}/actions/workflows/${workflowId}/dispatches`, { method: "POST", body: JSON.stringify({ ref }) }),
    rerun: (full: string, runId: number) => call<void>(`${repoPath(full)}/actions/runs/${runId}/rerun`, { method: "POST" }),
    releases: (full: string) => call<GhRelease[]>(`${repoPath(full)}/releases?per_page=10`),
    createIssue: (full: string, title: string, body: string, labels: string[] = []) =>
      call<GhIssue>(`${repoPath(full)}/issues`, { method: "POST", body: JSON.stringify({ title, body, labels }) }),
    /** Eventos públicos y privados del usuario (GitHub guarda ~90 días, máx. 300). */
    events: (login: string, page = 1) => call<GhEvent[]>(`/users/${encodeURIComponent(login)}/events?per_page=100&page=${page}`),
    deployments: (full: string) =>
      call<{ id: number; environment: string; created_at: string; sha: string; ref: string; creator: { login: string } }[]>(`${repoPath(full)}/deployments?per_page=10`),
  };
}

export type GithubClient = ReturnType<typeof github>;

/** Cliente de GitHub del usuario, o null si no ha dado permiso de repos. */
export async function githubFor(userId: string) {
  const token = await githubToken(userId);
  return token ? github(token) : null;
}

/** "fix(api): algo" → { type: "fix", text: "algo" } para el changelog. */
export function conventional(message: string) {
  const first = message.split("\n")[0];
  const m = first.match(/^(\w+)(\([^)]*\))?(!)?:\s*(.+)$/);
  const TYPES: Record<string, string> = { feat: "Nuevo", fix: "Arreglos", perf: "Rendimiento", refactor: "Mejoras internas", docs: "Documentación", chore: "Mantenimiento", style: "Estilo", test: "Pruebas", ci: "CI", build: "Build" };
  if (m) return { group: TYPES[m[1].toLowerCase()] ?? "Otros", text: m[4], breaking: !!m[3] };
  return { group: "Otros", text: first, breaking: false };
}

export function repoFromUrl(url: string) {
  return url.replace("https://api.github.com/repos/", "");
}
