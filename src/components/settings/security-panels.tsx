"use client";
import { useRouter } from "next/navigation";
import { PasswordPanel, SessionsPanel, type SecuritySession } from "@/components/arc/blocks/security-settings/security-settings";
import { changePassword, revokeSessionById } from "@/lib/actions/settings";
import { signOutOtherSessions } from "@/lib/actions/two-factor";

export function MatrixPasswordPanel(props: { hasPassword: boolean; changedLabel: string; otherSessions: number }) {
  const router = useRouter();
  return <PasswordPanel {...props} onChangePassword={changePassword} onDone={() => router.refresh()} />;
}

export function MatrixSessionsPanel({ sessions }: { sessions: SecuritySession[] }) {
  const router = useRouter();
  return (
    <SessionsPanel
      sessions={sessions}
      onRevoke={(id) => revokeSessionById(id)}
      onSignOutOthers={() => signOutOtherSessions()}
      onDone={() => router.refresh()}
    />
  );
}
