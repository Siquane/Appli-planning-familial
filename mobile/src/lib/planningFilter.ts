import type { Category, Member, Task } from "../api/types";

export const TASK_CATEGORIES: Category[] = ["École", "Travail", "Maison", "Santé", "Loisirs", "Sport"];

/**
 * Tâches visibles avec le filtre : celles d'au moins un membre choisi, plus
 * celles qui ne sont à personne en particulier. Aucun membre choisi = tout.
 * Les membres supprimés depuis sont ignorés.
 */
export function filterByMembers<T extends Pick<Task, "memberIds">>(tasks: T[], selected: string[], existing: string[]): T[] {
  const chosen = selected.filter((id) => existing.includes(id));
  if (chosen.length === 0) return tasks;
  return tasks.filter((t) => t.memberIds.length === 0 || t.memberIds.some((id) => chosen.includes(id)));
}

/** Coche ou décoche un membre (ou une catégorie) ; tous cochés revient à « Tous ». */
export function toggleMember(selected: string[], id: string, all: string[]): string[] {
  const next = selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id];
  return next.length >= all.length ? [] : next;
}

/** Tâches des catégories choisies. Aucune catégorie choisie = tout. */
export function filterByCategories<T extends Pick<Task, "category">>(tasks: T[], selected: string[]): T[] {
  const chosen = selected.filter((c) => (TASK_CATEGORIES as string[]).includes(c));
  if (chosen.length === 0) return tasks;
  return tasks.filter((t) => chosen.includes(t.category));
}

/** Sans les tâches récurrentes (« chaque semaine ») quand on les masque. */
export function filterRecurring<T extends Pick<Task, "recurring">>(tasks: T[], hide: boolean): T[] {
  return hide ? tasks.filter((t) => !t.recurring) : tasks;
}

/**
 * Les filtres du Planning qui cachent cette tâche (« Travail », « Jules »,
 * « sans récurrentes »), ou une liste vide si elle est visible.
 */
export function hidingFilters(
  task: Pick<Task, "category" | "memberIds" | "recurring">,
  filter: { memberIds: string[]; categories: string[]; hideRecurring: boolean },
  members: Pick<Member, "id" | "name">[],
): string[] {
  const out: string[] = [];
  if (!filterByCategories([task], filter.categories).length) out.push(filter.categories.filter((c) => (TASK_CATEGORIES as string[]).includes(c)).join(", "));
  // Le Planning ne montre qu'une personne à la fois : la première choisie qui existe encore.
  const person = members.find((m) => m.id === filter.memberIds.find((id) => members.some((x) => x.id === id)));
  if (person && !filterByMembers([task], [person.id], [person.id]).length) out.push(person.name);
  if (!filterRecurring([task], filter.hideRecurring).length) out.push("sans récurrentes");
  return out;
}

/** « Piscine » est enregistré, mais ton filtre « Travail » le cache. */
export const hiddenMessage = (h: { title: string; filters: string[] }) => `«\u00a0${h.title}\u00a0» est enregistré, mais ton filtre «\u00a0${h.filters.join(", ")}\u00a0» le cache.`;

/** École et Travail sont des créneaux, pas des tâches à cocher, un événement non plus ; un rendez-vous sur plusieurs jours se coche le dernier. */
export const NOT_CHECKABLE: Category[] = ["École", "Travail"];
export const isCheckable = (task: Pick<Task, "category" | "span" | "isEvent">) => !task.isEvent && !NOT_CHECKABLE.includes(task.category) && (!task.span || task.span.index === task.span.count - 1);
