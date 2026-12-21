import { getProjectBySlug, activityFeed } from "@/lib/queries";
import { ENTITY_LABELS } from "@/lib/activity";
import { toActivityEntries } from "@/lib/activity-view";
import { LiveActivity } from "@/components/activity/live-activity";

export default async function ProjectActivity({ params }: { params: Promise<{ slug: string }> }) {
  const p = await getProjectBySlug((await params).slug);
  const feed = await activityFeed({ projectId: p.id, limit: 200 });
  return (
    <LiveActivity items={toActivityEntries(feed, ENTITY_LABELS)} projectId={p.id} />
  );
}
