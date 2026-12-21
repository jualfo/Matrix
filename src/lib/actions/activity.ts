"use server";
import { z } from "zod";
import { authorize } from "@/lib/auth";
import { ENTITY_LABELS } from "@/lib/activity";
import { toActivityEntries } from "@/lib/activity-view";
import { activityFeed } from "@/lib/queries";

const input = z.object({ after: z.number().int().min(0), entityType: z.string().max(40).optional(), projectId: z.string().max(26).optional() });

/** Eventos posteriores al último que se ve en pantalla. */
export async function newActivity(raw: z.input<typeof input>) {
  await authorize();
  return toActivityEntries(await activityFeed({ ...input.parse(raw), limit: 50 }), ENTITY_LABELS);
}
