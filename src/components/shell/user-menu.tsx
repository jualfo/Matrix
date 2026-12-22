"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Monitor, Settings, ShieldCheck } from "lucide-react";
import { UserMenu as ArcMenu } from "@/components/arc/user-menu/user-menu";
import { setTheme } from "@/lib/actions/settings";
import { Button } from "@/components/ui/button";

type Props = {
  user: { name: string; email: string; image: string | null; role: string };
  theme: "dark" | "light";
  expanded?: boolean;
  onNavigate?: () => void;
};

export function UserMenu({ user, theme, expanded, onNavigate }: Props) {
  const router = useRouter();
  const logout = useRef<HTMLFormElement>(null);
  const [failed, setFailed] = useState(false);
  const [pending, start] = useTransition();
  const go = (path: string) => () => {
    onNavigate?.();
    router.push(path);
  };
  return (
    <>
      <ArcMenu
        align="start"
        user={{ name: user.name, email: user.email, avatarSrc: user.image || undefined, plan: user.role }}
        showName={expanded}
        theme={theme}
        onThemeChange={next => {
          if (pending) return;
          setFailed(false);
          start(async () => {
            try {
              await setTheme(next);
              document.documentElement.classList.toggle("dark", next === "dark");
            } catch { setFailed(true); }
          });
        }}
        items={[
          { label: "Perfil y ajustes", icon: <Settings size={16} />, onSelect: go("/ajustes") },
          { label: "Seguridad", icon: <ShieldCheck size={16} />, onSelect: go("/ajustes?seccion=seguridad") },
          { label: "Sesiones", icon: <Monitor size={16} />, onSelect: go("/ajustes?seccion=sesiones") },
        ]}
        onSignOut={() => logout.current?.requestSubmit()}
      />
      <form hidden ref={logout} action="/api/auth/logout" method="post" />
      {failed && <Button variant="outline" size="sm" className="!fixed inset-x-4 top-4 z-[80]" onClick={() => setFailed(false)} role="alert">No se pudo guardar el tema. Cerrar</Button>}
    </>
  );
}
