"use client";

import { useState } from "react";
import { NotificationCenter, type NotificationItem } from "@/components/arc/notification-center/notification-center";
import { markAlertsRead } from "@/lib/actions/infra";

export function Notifications({ items, count }: { items: NotificationItem[]; count: number }) {
  const [failed, setFailed] = useState(false);
  const [revision, reset] = useState(0);
  const [open, setOpen] = useState(false);
  async function save(id?: string, read = true) {
    const fd = new FormData();
    if (id) fd.set("id", id);
    fd.set("read", String(read));
    setFailed(false);
    try {
      await markAlertsRead(fd);
    } catch {
      reset(n => n + 1);
      setFailed(true);
    }
  }
  return (
    <>
      <NotificationCenter key={revision + ":" + items.map(i => i.id + Number(i.read)).join("-")}
        notifications={items} label="Alertas" open={open} onOpenChange={setOpen}
        totalUnread={count} onReadChange={(item, read) => save(item.id, read)} onReadAll={() => save()} />
      {failed && <button className="fixed inset-x-4 bottom-4 z-[99] rounded-lg border bg-popover p-3 text-xs" onClick={() => setFailed(false)}>No se pudo guardar la lectura. Cerrar</button>}
    </>
  );
}
