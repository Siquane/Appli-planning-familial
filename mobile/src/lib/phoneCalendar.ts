import type { Member, SchoolHoliday, Task, Weekday, WorkWeek } from "../api/types";
import { whoLabel } from "../widgets/snapshot";
import { addDays, dayKey, parseDay, tasksOn, weekOfDay } from "./appointments";
import { applyHolidayMode, isHoliday } from "./schoolHolidays";
import { applyWorkWeeks } from "./workWeeks";

// Calendrier du téléphone, dans les deux sens. Ici, seulement les calculs ; les
// appels au téléphone sont dans phoneCalendarSync.ts.

/** Ce qui est copié dans le téléphone. */
export type CopyChoice = "all" | "appointments";

/** Semaines de tâches copiées d'avance (prolongées à chaque ouverture de l'appli). */
export const COPY_WEEKS = 8;
/** Les rendez-vous datés sont copiés jusqu'à un an. */
export const COPY_DAYS = 365;

/** Un événement à écrire, ou déjà écrit, dans le calendrier « Passerelle ». */
export interface CopiedEvent {
  title: string;
  start: Date;
  end: Date;
  /** Journée entière : `start` et `end` à minuit, heure du téléphone, `end` non compris. */
  allDay: boolean;
  location: string;
  notes: string;
}

const midnight = (day: string) => {
  const d = parseDay(day);
  d.setHours(0, 0, 0, 0);
  return d;
};

function toEvent(task: Task, day: string, members: Member[]): CopiedEvent {
  const [h, m] = task.time.split(":").map(Number);
  const at = (minutes: number) => {
    const d = parseDay(day);
    d.setHours(h, m + minutes, 0, 0);
    return d;
  };
  const allDay = !!task.allDay;
  const who = whoLabel(task.memberIds, members);
  return { title: who ? `${task.title} (${who})` : task.title, start: at(0), end: allDay ? midnight(addDays(day, Math.round(task.duration / 1440))) : at(Math.max(0, task.duration)), allDay, location: task.location?.trim() ?? "", notes: task.notes?.trim() ?? "" };
}

/**
 * Tout ce qui doit se trouver dans le calendrier « Passerelle », à partir du
 * lundi de cette semaine : chaque tâche à sa vraie date (vacances et semaines de
 * travail différentes comprises), et les rendez-vous.
 */
export function eventsToCopy(tasks: Task[], opts: { members: Member[]; workWeeks: WorkWeek[]; holidays: SchoolHoliday[]; copy: CopyChoice; now?: Date }): CopiedEvent[] {
  const from = weekOfDay(dayKey(opts.now ?? new Date()));
  const until = addDays(from, COPY_DAYS);
  const out = tasks
    .filter((t) => t.appointmentDate && t.appointmentDate >= from && t.appointmentDate < until)
    .map((t) => toEvent(t, t.appointmentDate!, opts.members));
  if (opts.copy === "all") {
    const weekly = tasks.filter((t) => !t.appointmentDate);
    for (let w = 0; w < COPY_WEEKS; w++) {
      const week = addDays(from, 7 * w);
      const shown = applyWorkWeeks(weekly, opts.workWeeks, week);
      for (let wd = 0; wd < 7; wd++) {
        const day = addDays(week, wd);
        const onDay = tasksOn(shown, wd as Weekday, week);
        for (const t of isHoliday(opts.holidays, day) ? applyHolidayMode(onDay) : onDay) out.push(toEvent(t, day, opts.members));
      }
    }
  }
  return out;
}

const signature = (e: CopiedEvent) => JSON.stringify([e.title, e.start.getTime(), e.end.getTime(), e.allDay, e.location, e.notes]);

/**
 * Compare avec ce que le téléphone contient déjà : à créer, à enlever. Un
 * événement modifié est enlevé puis recréé. Rien à retenir d'une fois sur
 * l'autre : une copie interrompue se termine à la suivante, sans doublon.
 */
export function diffEvents<T extends CopiedEvent>(wanted: CopiedEvent[], existing: T[]): { create: CopiedEvent[]; remove: T[] } {
  const left = new Map<string, T[]>();
  for (const e of existing) left.set(signature(e), [...(left.get(signature(e)) ?? []), e]);
  const create = wanted.filter((e) => !left.get(signature(e))?.pop());
  return { create, remove: [...left.values()].flat() };
}

// ---------------------------------------------------------------------------
// Du téléphone vers le Planning.

/** Un événement du téléphone. Reste sur ce téléphone : jamais envoyé au serveur. */
export interface PhoneEvent {
  id: string;
  title: string;
  /** Dates ISO ; pour une journée entière, `start` et `end` sont des jours « AAAA-MM-JJ », `end` compris. */
  start: string;
  end: string;
  allDay: boolean;
  location: string;
  calendar: string;
  color: string | null;
}

/** La part d'un événement qui tombe un jour donné. */
export interface PhoneDayEvent extends PhoneEvent {
  key: string;
  /** « HH:MM », vide pour une journée entière. */
  time: string;
  /** Ce qu'on lit sous l'heure : durée, « début », « fin »… */
  until: string;
}

/**
 * Premier et dernier jour d'une journée entière. Android la donne de minuit à
 * minuit en temps universel (fin non comprise), l'iPhone en heure locale.
 */
export function allDayRange(start: Date, end: Date, android: boolean): { start: string; end: string } {
  const key = (d: Date) => (android ? d.toISOString().slice(0, 10) : dayKey(d));
  const first = key(start);
  const last = key(new Date(end.getTime() - 1));
  return { start: first, end: last < first ? first : last };
}

/** Journée entière lue sur le téléphone, ramenée à minuit heure locale (comme `CopiedEvent`). */
export function fromPhoneAllDay(start: Date, end: Date, android: boolean): { start: Date; end: Date } {
  const range = allDayRange(start, end, android);
  return { start: midnight(range.start), end: midnight(addDays(range.end, 1)) };
}

/** L'inverse, à l'écriture : temps universel pour Android, dernière seconde du dernier jour pour l'iPhone. */
export function toPhoneAllDay(start: Date, end: Date, android: boolean): { startDate: Date; endDate: Date; timeZone?: string } {
  if (!android) return { startDate: start, endDate: new Date(end.getTime() - 1000) };
  const utc = (d: Date) => new Date(`${dayKey(d)}T00:00:00Z`);
  return { startDate: utc(start), endDate: utc(end), timeZone: "UTC" };
}

const hhmm = (d: Date) => `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/**
 * Les événements du téléphone ce jour-là, journées entières d'abord. Un
 * événement déjà noté dans Passerelle (même titre, même heure) n'apparaît pas deux fois.
 */
export function phoneEventsOn(events: PhoneEvent[], day: string, tasks: Pick<Task, "title" | "time" | "allDay">[] = []): PhoneDayEvent[] {
  const midnight = parseDay(day);
  midnight.setHours(0, 0, 0, 0);
  const next = parseDay(addDays(day, 1));
  next.setHours(0, 0, 0, 0);
  const out: PhoneDayEvent[] = [];
  for (const e of events) {
    const key = `${e.id}:${e.start}`;
    if (e.allDay) {
      if (e.start <= day && day <= e.end) out.push({ ...e, key, time: "", until: "" });
      continue;
    }
    const start = new Date(e.start);
    const end = new Date(e.end);
    const instant = start.getTime() === end.getTime();
    if (start >= next || (instant ? start < midnight : end <= midnight)) continue;
    const startsToday = start >= midnight;
    const endsToday = end <= next;
    // Au milieu d'un événement sur plusieurs jours : toute la journée.
    if (!startsToday && !endsToday) out.push({ ...e, key, time: "", until: "" });
    else if (!startsToday) out.push({ ...e, key, time: "00:00", until: `→ ${hhmm(end)}` });
    else out.push({ ...e, key, time: hhmm(start), until: instant ? "" : endsToday ? `→ ${hhmm(end)}` : "début" });
  }
  return out.filter((e) => !tasks.some((t) => (t.allDay ? "" : t.time) === e.time && same(t.title, e.title))).sort((a, b) => a.time.localeCompare(b.time));
}
