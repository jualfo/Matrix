import { cn } from "@/lib/utils";

export function Avatar({ name, image, className }: { name: string; image: string | null; className?: string }) {
  const initials = name
    .split(" ")
    .map((w) => w[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();
  return image ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={image} alt="" referrerPolicy="no-referrer" className={cn("size-8 rounded-full object-cover", className)} />
  ) : (
    <span className={cn("grid size-8 place-items-center rounded-full bg-muted text-xs font-medium", className)}>{initials}</span>
  );
}
