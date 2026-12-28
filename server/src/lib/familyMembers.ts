import { prisma } from "../db";

/**
 * Parmi ces membres, ceux qui font (encore) partie de la famille, une fois
 * chacun. Un membre supprimé entre-temps (modification faite hors connexion)
 * est ignoré plutôt que de faire échouer tout l'enregistrement.
 */
export async function familyMemberIds(familyId: string, ids: string[]): Promise<string[]> {
  if (!ids.length) return [];
  const found = await prisma.familyMember.findMany({ where: { userId: familyId, id: { in: ids } }, select: { id: true }, orderBy: { order: "asc" } });
  return found.map((m) => m.id);
}
