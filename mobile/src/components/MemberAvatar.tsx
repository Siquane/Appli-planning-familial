import { Avatar } from "./Avatar";
import { useMembers } from "../hooks/useApi";
import { memberAvatarColors } from "../lib/planningView";
import { useAuthStore } from "../state/authStore";
import { color } from "../theme/tokens";
import type { Member } from "../api/types";

// Le rond d'un membre : la même couleur sur tous les écrans, celle de sa bulle
// du Planning (sa place dans la liste de la famille).
export function MemberAvatar({ member, size }: { member: Pick<Member, "id" | "name">; size?: number }) {
  const { data: members = [] } = useMembers();
  return <Avatar initials={member.name} {...memberAvatarColors(members, member.id)} size={size} />;
}

/** Le rond d'un compte : un enfant garde sa couleur de membre, un parent a celle de l'appli. */
export function AccountAvatar({ initials, memberId, size }: { initials: string; memberId?: string | null; size?: number }) {
  const { data: members = [] } = useMembers();
  const colors = memberId ? memberAvatarColors(members, memberId) : { bg: color.accent800, fg: color.accent100 };
  return <Avatar initials={initials} {...colors} size={size} />;
}

export function MyAvatar({ size }: { size?: number }) {
  const user = useAuthStore((s) => s.user);
  return <AccountAvatar initials={user?.initials ?? ""} memberId={user?.childMemberId} size={size} />;
}
