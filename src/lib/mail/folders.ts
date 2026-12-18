import {
  Archive,
  ChevronsRight,
  Clock,
  File,
  Inbox,
  Info,
  Mails,
  MessagesSquare,
  OctagonAlert,
  Send,
  ShoppingBag,
  Star,
  Tag,
  Trash2,
  Users,
  type LucideIcon,
} from "lucide-react";
import type { MailCategory, MailFolder } from "./types";

export const FOLDER_META: Record<MailFolder, { label: string; icon: LucideIcon; group: "main" | "more" | "cat" }> = {
  inbox: { label: "Recibidos", icon: Inbox, group: "main" },
  starred: { label: "Destacados", icon: Star, group: "main" },
  snoozed: { label: "Pospuestos", icon: Clock, group: "main" },
  important: { label: "Importantes", icon: ChevronsRight, group: "main" },
  sent: { label: "Enviados", icon: Send, group: "main" },
  drafts: { label: "Borradores", icon: File, group: "main" },
  all: { label: "Todos", icon: Mails, group: "more" },
  spam: { label: "Spam", icon: OctagonAlert, group: "more" },
  trash: { label: "Papelera", icon: Trash2, group: "more" },
  archive: { label: "Archivados", icon: Archive, group: "more" },
  cat_purchases: { label: "Compras", icon: ShoppingBag, group: "cat" },
  cat_social: { label: "Social", icon: Users, group: "cat" },
  cat_updates: { label: "Notificaciones", icon: Info, group: "cat" },
  cat_forums: { label: "Foros", icon: MessagesSquare, group: "cat" },
  cat_promotions: { label: "Promociones", icon: Tag, group: "cat" },
};

export const TAB_META: Record<MailCategory, { label: string; icon: LucideIcon; color: string }> = {
  primary: { label: "Principal", icon: Inbox, color: "#3b82f6" },
  promotions: { label: "Promociones", icon: Tag, color: "#22c55e" },
  social: { label: "Social", icon: Users, color: "#3b82f6" },
  updates: { label: "Notificaciones", icon: Info, color: "#f59e0b" },
  forums: { label: "Foros", icon: MessagesSquare, color: "#a855f7" },
};

/** Arma la URL de la bandeja conservando los filtros. */
export function mailHref(p: { carpeta?: string; tab?: string; cuenta?: string; etiqueta?: string; q?: string; pag?: string; noleidos?: string }) {
  const s = new URLSearchParams();
  for (const [k, v] of Object.entries(p)) if (v) s.set(k, v);
  const q = s.toString();
  return q ? `/correo?${q}` : "/correo";
}
