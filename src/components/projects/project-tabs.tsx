"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { PROJECT_SECTIONS } from "@/lib/project-sections";
import { cn } from "@/lib/utils";

export function ProjectTabs({ slug }: { slug: string }) {
  const pathname = usePathname();
  const current = pathname.split("/")[3] ?? "";
  return (
    <nav className="-mx-1 flex gap-1 overflow-x-auto border-b border-border px-1" aria-label="Secciones del proyecto">
      {PROJECT_SECTIONS.map((s) => (
        <Link
          key={s.id || "resumen"}
          href={`/proyectos/${slug}${s.id ? "/" + s.id : ""}`}
          className={cn(
            "relative shrink-0 px-2.5 pb-2.5 pt-1 text-[13px] text-muted-foreground transition-colors hover:text-foreground",
            current === s.id && "text-foreground after:absolute after:inset-x-1 after:-bottom-px after:h-0.5 after:rounded after:bg-foreground",
            !s.ready && "opacity-60",
          )}
        >
          {s.label}
        </Link>
      ))}
    </nav>
  );
}
