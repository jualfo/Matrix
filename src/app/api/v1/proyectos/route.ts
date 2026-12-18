import { NextResponse } from "next/server";
import { apiCaller } from "@/lib/dev/api-auth";
import { listProjects } from "@/lib/queries";

export async function GET(req: Request) {
  const c = await apiCaller(req);
  if (c instanceof NextResponse) return c;
  const projects = (await listProjects()).filter((p) => !c.projectId || p.id === c.projectId);
  return NextResponse.json(
    projects.map((p) => ({ slug: p.slug, key: p.key, name: p.name, client: p.client, status: p.status, dueDate: p.dueDate, repo: p.repo, domain: p.domain, tasks: p.stats })),
  );
}
