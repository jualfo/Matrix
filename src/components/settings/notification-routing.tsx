"use client";
import { NotificationPreferences } from "@/components/arc/blocks/notification-preferences/notification-preferences";
import { categories, channels, type Routing } from "@/components/arc/blocks/notification-preferences/notification-preferences-data";
import { saveNotificationRouting } from "@/lib/actions/settings";

/** Matriz de alertas × canales (Matrix, correo, webhook). Se guarda sola en cada cambio. */
export function NotificationRouting({ routing, muted, email }: { routing: Routing; muted: string[]; email: string }) {
  return (
    <NotificationPreferences
      embedded
      title="Notificaciones"
      categories={categories}
      channels={channels}
      routing={routing}
      muted={muted}
      projects={[]}
      overrides={{}}
      recipient={{ name: "Tú", email, workspace: "Matrix" }}
      onChange={(state) => saveNotificationRouting({ routing: state.routing as Record<string, Record<string, boolean>>, muted: state.muted })}
    />
  );
}
