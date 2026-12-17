"use client";
import * as DM from "@radix-ui/react-dropdown-menu";
import Link from "next/link";
import { LogOut, Settings, ShieldCheck } from "lucide-react";
import { Avatar } from "./avatar";

export function UserMenu({ user }: { user: { name: string; email: string; image: string | null; role: string } }) {
  const item = "flex h-8 cursor-pointer items-center gap-2 rounded-md px-2 text-sm outline-none data-[highlighted]:bg-accent [&_svg]:size-4";
  return (
    <DM.Root>
      <DM.Trigger className="mt-1 rounded-full outline-none ring-ring/50 focus-visible:ring-2" aria-label="Tu cuenta">
        <Avatar name={user.name} image={user.image} />
      </DM.Trigger>
      <DM.Portal>
        <DM.Content side="right" align="end" sideOffset={10} className="z-50 w-60 rounded-lg border border-border bg-popover p-1 shadow-xl">
          <div className="px-2 py-2">
            <p className="text-sm font-medium">{user.name}</p>
            <p className="truncate text-xs text-muted-foreground">{user.email}</p>
          </div>
          <DM.Separator className="my-1 h-px bg-border" />
          <DM.Item asChild className={item}>
            <Link href="/ajustes"><Settings /> Ajustes</Link>
          </DM.Item>
          <DM.Item asChild className={item}>
            <Link href="/ajustes/seguridad"><ShieldCheck /> Seguridad</Link>
          </DM.Item>
          <DM.Separator className="my-1 h-px bg-border" />
          <form action="/api/auth/logout" method="post">
            <DM.Item asChild className={item}>
              <button type="submit" className="w-full"><LogOut /> Cerrar sesión</button>
            </DM.Item>
          </form>
        </DM.Content>
      </DM.Portal>
    </DM.Root>
  );
}
