import type { Task, Weekday, WorkChange, WorkHours, WorkWeek } from "../api/types";
import { addDays, dayKey, weekOfDay, weekTitle } from "./appointments";
import { WEEKDAYS_SHORT } from "./weekdays";

// Heures de travail différentes pour une seule semaine. La semaine type ne
// change jamais : ses tâches Travail sont transformées à l'affichage (même
// règle que le serveur, server/src/lib/workWeeks.ts).

/** Durée en minutes, même quand le travail finit après minuit. */
export function workMinutes(start: string, end: string): number {
  const min = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
  return (min(end) - min(start) + 1440) % 1440;
}

type WorkTask = Pick<Task, "id" | "appointmentDate" | "weekday" | "time" | "duration" | "holidayMode">;

/** `weekFor` : le lundi de la semaine montrée pour chaque jour (0 = lundi). */
function transform<T extends WorkTask>(tasks: T[], weeks: WorkWeek[], weekFor: (weekday: number) => string): T[] {
  let out = tasks;
  for (const row of weeks) {
    const linked = tasks.filter((t) => !t.appointmentDate && row.taskIds.includes(t.id)).sort((a, b) => a.weekday - b.weekday || a.time.localeCompare(b.time));
    if (!linked.length) continue;
    for (const c of row.changes) {
      if (weekFor(c.day) !== row.week) continue;
      const onDay = linked.filter((t) => t.weekday === c.day);
      out = out.filter((t) => !onDay.includes(t));
      if (!c.start || !c.end) continue;
      const base = onDay[0] ?? linked[0];
      // Un jour ajouté : une copie, dont l'identifiant garde celui de la vraie tâche.
      out = [...out, { ...base, id: onDay.length ? base.id : `${base.id}~${c.day}`, weekday: c.day, time: c.start, duration: workMinutes(c.start, c.end), holidayMode: "keep" }];
    }
  }
  return out;
}

/** Les tâches telles qu'elles sont la semaine du lundi `week`. */
export function applyWorkWeeks<T extends WorkTask>(tasks: T[], weeks: WorkWeek[], week: string): T[] {
  return transform(tasks, weeks, () => week);
}

/** Pour les rappels, récaps et widgets : chaque jour selon sa prochaine date (aujourd'hui compris). */
export function applyWorkWeeksAhead<T extends WorkTask>(tasks: T[], weeks: WorkWeek[], now: Date = new Date()): T[] {
  const today = dayKey(now);
  const todayWd = (now.getDay() + 6) % 7;
  return transform(tasks, weeks, (wd) => weekOfDay(addDays(today, (wd - todayWd + 7) % 7)));
}

/** « abc~5 » (jour ajouté une semaine) → la vraie tâche et le jour montré. */
export function realTask(id: string): { id: string; weekday: Weekday | null } {
  const at = id.lastIndexOf("~");
  return at < 0 ? { id, weekday: null } : { id: id.slice(0, at), weekday: Number(id.slice(at + 1)) as Weekday };
}

export interface WorkDay {
  on: boolean;
  start: string;
  end: string;
}

const usualDay = (work: WorkHours, day: number): WorkDay => ({ on: work.days.includes(day), start: work.start, end: work.end });

/** Les 7 jours à montrer : horaires habituels, puis les changements de la semaine. */
export function weekDays(work: WorkHours, changes: WorkChange[] = []): WorkDay[] {
  return WEEKDAYS_SHORT.map((_, day) => {
    const usual = usualDay(work, day);
    const c = changes.find((x) => x.day === day);
    if (!c) return usual;
    return c.start && c.end ? { on: true, start: c.start, end: c.end } : { ...usual, on: false };
  });
}

/** Seulement les jours différents des horaires habituels. */
export function weekChanges(work: WorkHours, days: WorkDay[]): WorkChange[] {
  return days.flatMap((d, i) => {
    const usual = usualDay(work, i);
    if (d.on === usual.on && (!d.on || (d.start === usual.start && d.end === usual.end))) return [];
    return [{ day: i as Weekday, start: d.on ? d.start : null, end: d.on ? d.end : null }];
  });
}

/** « Lun 08:00–12:00, Mar pas de travail » */
export function changesSummary(changes: WorkChange[]): string {
  return changes.map((c) => `${WEEKDAYS_SHORT[c.day]} ${c.start && c.end ? `${c.start}–${c.end}` : "pas de travail"}`).join(", ");
}

/** « cette semaine », « semaine prochaine », « semaine du 11 janv. » au milieu d'une phrase. */
export function weekInText(week: string, current?: string): string {
  const title = weekTitle(week, current);
  return title.charAt(0).toLowerCase() + title.slice(1);
}

export interface WorkTaskGroup {
  key: string;
  title: string;
  memberIds: string[];
  tasks: Task[];
}

/** Les tâches Travail de la semaine type ; celles d'une même série forment un groupe. */
export function workTaskGroups(tasks: Task[]): WorkTaskGroup[] {
  const map = new Map<string, WorkTaskGroup>();
  for (const t of [...tasks].sort((a, b) => a.weekday - b.weekday)) {
    if (t.category !== "Travail" || t.appointmentDate) continue;
    const key = t.seriesId ?? `${t.title.trim().toLowerCase()}|${[...t.memberIds].sort().join(",")}`;
    const group = map.get(key);
    if (group) group.tasks.push(t);
    else map.set(key, { key, title: t.title, memberIds: t.memberIds, tasks: [t] });
  }
  return [...map.values()];
}

const firstName = (name: string | undefined) => (name ?? "").trim().split(/\s+/)[0].normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/** Cochés d'avance : ce qui était déjà choisi, sinon les tâches où la personne connectée est seule indiquée. */
export function defaultGroups(groups: WorkTaskGroup[], members: { id: string; name: string }[], userName: string | undefined, saved?: string[]): string[] {
  if (saved) return groups.filter((g) => g.tasks.some((t) => saved.includes(t.id))).map((g) => g.key);
  const me = members.find((m) => firstName(m.name) !== "" && firstName(m.name) === firstName(userName));
  return groups.filter((g) => !!me && g.memberIds.length === 1 && g.memberIds[0] === me.id).map((g) => g.key);
}
