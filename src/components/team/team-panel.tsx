"use client";
import { useRouter } from "next/navigation";
import { TeamMembers, type TeamInvite, type TeamMember } from "@/components/arc/blocks/team-members/team-members";
import { changeMemberRole, inviteMembers, removeMemberById, resendInvitation, revokeInvitationById } from "@/lib/actions/team";

export function TeamPanel({ members, invites, canManage }: { members: TeamMember[]; invites: TeamInvite[]; canManage: boolean }) {
  const router = useRouter();
  // Tras cada cambio se refresca la página para que el resto (tabla de roles, conteos) siga al día.
  const then = <T,>(p: Promise<T>) => p.finally(() => router.refresh());
  return (
    <TeamMembers
      members={members}
      invites={invites}
      canManage={canManage}
      onInvite={(emails, role) => then(inviteMembers(emails, role))}
      onChangeRole={(id, role) => then(changeMemberRole(id, role))}
      onRemove={(id) => then(removeMemberById(id))}
      onResend={(id) => resendInvitation(id)}
      onRevoke={(id) => then(revokeInvitationById(id))}
    />
  );
}
