"use server";
import { z } from "zod";
import { authorize } from "@/lib/auth";
import { SpotifyError, sp } from "@/lib/spotify";

export type MusicResult = { ok?: boolean; error?: string };

const input = z.discriminatedUnion("op", [
  z.object({ op: z.literal("play"), deviceId: z.string().optional(), contextUri: z.string().optional(), uris: z.array(z.string()).max(50).optional(), offset: z.number().int().min(0).optional(), offsetUri: z.string().startsWith("spotify:").optional() }),
  z.object({ op: z.literal("pause"), deviceId: z.string().optional() }),
  z.object({ op: z.literal("next") }),
  z.object({ op: z.literal("previous") }),
  z.object({ op: z.literal("seek"), ms: z.number().int().min(0) }),
  z.object({ op: z.literal("volume"), percent: z.number().int().min(0).max(100) }),
  z.object({ op: z.literal("shuffle"), state: z.boolean() }),
  z.object({ op: z.literal("repeat"), state: z.enum(["off", "track", "context"]) }),
  z.object({ op: z.literal("transfer"), deviceId: z.string(), play: z.boolean().default(true) }),
  z.object({ op: z.literal("queue"), uri: z.string() }),
]);

export async function musicControl(raw: unknown): Promise<MusicResult> {
  try {
    const { user } = await authorize();
    const a = input.parse(raw);
    const dev = "deviceId" in a && a.deviceId ? `?device_id=${encodeURIComponent(a.deviceId)}` : "";
    switch (a.op) {
      case "play":
        await sp(user.id, `/me/player/play${dev}`, { method: "PUT", body: JSON.stringify(a.contextUri ? { context_uri: a.contextUri, ...(a.offsetUri ? { offset: { uri: a.offsetUri } } : a.offset != null ? { offset: { position: a.offset } } : {}) } : a.uris ? { uris: a.uris } : {}) });
        break;
      case "pause":
        await sp(user.id, `/me/player/pause${dev}`, { method: "PUT" });
        break;
      case "next":
        await sp(user.id, "/me/player/next", { method: "POST" });
        break;
      case "previous":
        await sp(user.id, "/me/player/previous", { method: "POST" });
        break;
      case "seek":
        await sp(user.id, `/me/player/seek?position_ms=${a.ms}`, { method: "PUT" });
        break;
      case "volume":
        await sp(user.id, `/me/player/volume?volume_percent=${a.percent}`, { method: "PUT" });
        break;
      case "shuffle":
        await sp(user.id, `/me/player/shuffle?state=${a.state}`, { method: "PUT" });
        break;
      case "repeat":
        await sp(user.id, `/me/player/repeat?state=${a.state}`, { method: "PUT" });
        break;
      case "transfer":
        await sp(user.id, "/me/player", { method: "PUT", body: JSON.stringify({ device_ids: [a.deviceId], play: a.play }) });
        break;
      case "queue":
        await sp(user.id, `/me/player/queue?uri=${encodeURIComponent(a.uri)}`, { method: "POST" });
        break;
    }
    return { ok: true };
  } catch (e) {
    return { error: e instanceof SpotifyError || e instanceof Error ? e.message : "Error con Spotify" };
  }
}

export async function disconnectSpotify() {
  const { user } = await authorize();
  const { db, schema } = await import("@/db");
  const { and, eq } = await import("drizzle-orm");
  await db()
    .delete(schema.integrations)
    .where(and(eq(schema.integrations.userId, user.id), eq(schema.integrations.provider, "spotify")));
  const { revalidatePath } = await import("next/cache");
  revalidatePath("/musica", "layout");
}
