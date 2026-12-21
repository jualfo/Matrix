"use client";
import { useCallback } from "react";
import { ActivityFeed, type ActivityEntry } from "@/components/arc/blocks/activity-feed/activity-feed";
import { newActivity } from "@/lib/actions/activity";

/** Registro de actividad; con `live` busca novedades cada 30 s mientras la pestaña está a la vista. */
export function LiveActivity({ items, live = true, entityType, projectId }: { items: ActivityEntry[]; live?: boolean; entityType?: string; projectId?: string }) {
  const poll = useCallback((after: string) => newActivity({ after: Number(after), entityType, projectId }), [entityType, projectId]);
  return <ActivityFeed items={items} poll={live ? poll : undefined} />;
}
