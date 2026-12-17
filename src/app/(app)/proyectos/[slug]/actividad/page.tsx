import { getProjectBySlug, activityFeed } from "@/lib/queries";
import { Card, CardContent } from "@/components/ui/card";
import { ActivityList } from "@/components/activity/activity-list";

export default async function ProjectActivity({ params }: { params: Promise<{ slug: string }> }) {
  const p = await getProjectBySlug((await params).slug);
  const feed = await activityFeed({ projectId: p.id, limit: 200 });
  return (
    <Card>
      <CardContent className="pt-5">
        <ActivityList items={feed} />
      </CardContent>
    </Card>
  );
}
