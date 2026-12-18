import { requireUser } from "@/lib/auth";
import { githubFor } from "@/lib/github";
import { PageHeader } from "@/components/ui/page-header";
import { ConnectGithub } from "@/components/github/connect";
import { IssueList } from "@/components/github/issue-list";

export const metadata = { title: "Issues" };

export default async function Page() {
  const { user } = await requireUser();
  const gh = await githubFor(user.id);
  if (!gh) return <ConnectGithub />;
  const me = await gh.me();
  const [mine, other] = await Promise.all([gh.search(`is:issue is:open archived:false user:${me.login}`), gh.search(`is:issue is:open assignee:${me.login}`)]);
  return (
    <>
      <PageHeader title="Issues" />
      <div className="grid gap-6">
        <section className="grid gap-2">
          <h2 className="text-sm font-medium">Asignadas a ti ({other.total_count})</h2>
          <IssueList items={other.items} empty="Nada pendiente." />
        </section>
        <section className="grid gap-2">
          <h2 className="text-sm font-medium">En tus repos ({mine.total_count})</h2>
          <IssueList items={mine.items} empty="Nada abierto." />
        </section>
      </div>
    </>
  );
}
