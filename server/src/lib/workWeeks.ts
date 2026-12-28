import { prisma } from "../db";
import type { WorkChange } from "./scheduling";

// Heures de travail différentes pour une seule semaine (WorkWeek). La semaine
// type n'est jamais modifiée : on la transforme à la lecture. Même règle que
// l'appli (mobile/src/lib/workWeeks.ts).

export interface WorkWeekRow {
  changes: WorkChange[];
  taskIds: string[];
}

/** Relit la colonne JSON `changes` ; ce qui n'a pas la bonne forme est ignoré. */
export function parseChanges(raw: unknown): WorkChange[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((c) => {
    if (!c || typeof c !== "object" || typeof c.day !== "number") return [];
    const set = typeof c.start === "string" && typeof c.end === "string";
    return [{ day: c.day, start: set ? c.start : null, end: set ? c.end : null }];
  });
}

/** Durée en minutes, même quand le travail finit après minuit. */
export function workMinutes(start: string, end: string): number {
  const min = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
  return (min(end) - min(start) + 1440) % 1440;
}

type WorkTask = { id: string; appointmentDate: string | null; weekday: number; time: string; duration: number; holidayMode: string };

/**
 * Les tâches d'une semaine avec les heures de cette semaine : un jour changé
 * montre une seule tâche Travail à ses nouvelles heures (copiée d'un autre jour
 * s'il n'en avait pas), un jour non travaillé n'en montre plus.
 */
export function applyWorkWeeks<T extends WorkTask>(tasks: T[], rows: WorkWeekRow[]): T[] {
  let out = tasks;
  for (const row of rows) {
    const linked = tasks.filter((t) => !t.appointmentDate && row.taskIds.includes(t.id)).sort((a, b) => a.weekday - b.weekday || a.time.localeCompare(b.time));
    if (!linked.length) continue;
    for (const c of row.changes) {
      const onDay = linked.filter((t) => t.weekday === c.day);
      out = out.filter((t) => !onDay.includes(t));
      if (!c.start || !c.end) continue;
      const base = onDay[0] ?? linked[0];
      out = [...out, { ...base, id: onDay.length ? base.id : `${base.id}~${c.day}`, weekday: c.day, time: c.start, duration: workMinutes(c.start, c.end), holidayMode: "keep" }];
    }
  }
  return out;
}

/** Les semaines spéciales de tous les comptes de la famille pour ce lundi. */
export async function familyWorkWeeks(familyId: string, week: string): Promise<WorkWeekRow[]> {
  const rows = await prisma.workWeek.findMany({
    where: { week, account: { OR: [{ id: familyId }, { familyOwnerId: familyId }] } },
    select: { changes: true, taskIds: true },
    orderBy: { createdAt: "asc" },
  });
  return rows.map((r) => ({ changes: parseChanges(r.changes), taskIds: r.taskIds }));
}
