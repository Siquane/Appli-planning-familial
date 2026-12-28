import type { DaySpan, Task, Weekday } from "../api/types";
import { weekKey } from "./stars";

// Rendez-vous : une tâche avec une date précise (« AAAA-MM-JJ »). Les autres
// tâches forment la semaine type et s'affichent toutes les semaines.

const MONTHS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
const DAYS = ["lun.", "mar.", "mer.", "jeu.", "ven.", "sam.", "dim."];

/** Un rappel la veille part à cette heure. */
export const EVE_REMINDER_TIME = "20:00";

export const isAppointment = (t: Pick<Task, "appointmentDate">) => !!t.appointmentDate;

const pad = (n: number) => String(n).padStart(2, "0");

/** « AAAA-MM-JJ » en heure locale. */
export function dayKey(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Midi local du jour (évite les surprises du changement d'heure). */
export function parseDay(key: string): Date {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d, 12);
}

export function addDays(key: string, n: number): string {
  const d = parseDay(key);
  d.setDate(d.getDate() + n);
  return dayKey(d);
}

/** Lundi de la semaine décalée de `n` semaines. */
export const shiftWeek = (week: string, n: number) => addDays(week, 7 * n);

/** Lundi de la semaine qui contient ce jour. */
export const weekOfDay = (day: string) => weekKey(parseDay(day));

/** 0 = lundi … 6 = dimanche. */
export const weekdayOfDay = (day: string) => ((parseDay(day).getDay() + 6) % 7) as Weekday;

// Rendez-vous sur plusieurs jours : la durée (en minutes) va jusqu'à l'heure de
// fin, même des jours plus tard. Même calcul que server/src/lib/multiDay.ts.
const DAY = 24 * 60;
/** Un rendez-vous dure au plus 62 jours (les vacances d'été), comme sur le serveur. */
export const MAX_APPOINTMENT_MINUTES = 62 * DAY;

type Dated = Pick<Task, "appointmentDate" | "time" | "duration">;

const minutesOf = (time: string) => {
  const [h, m] = time.split(":").map(Number);
  return h * 60 + m;
};

const clock = (minutes: number) => `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;

/** Jour et heure de fin d'un rendez-vous. */
export function appointmentEnd(day: string, time: string, duration: number): { day: string; time: string } {
  const end = minutesOf(time) + duration;
  return { day: addDays(day, Math.floor(end / DAY)), time: clock(end % DAY) };
}

/** Minutes du début à la fin (négatif si la fin est avant). */
export function minutesBetween(start: { day: string; time: string }, end: { day: string; time: string }): number {
  const days = Math.round((parseDay(end.day).getTime() - parseDay(start.day).getTime()) / 86_400_000);
  return days * DAY + minutesOf(end.time) - minutesOf(start.time);
}

/** Un rendez-vous, une part par jour ; le reste tel quel. Une fin à minuit ne compte pas le jour suivant. */
export function splitDays<T extends Dated & Pick<Task, "weekday">>(task: T): (T & { span?: DaySpan })[] {
  if (!task.appointmentDate) return [task];
  const start = minutesOf(task.time);
  const end = start + task.duration;
  const count = Math.ceil(end / DAY);
  if (!(count > 1)) return [task];
  return Array.from({ length: count }, (_, index) => {
    const day = addDays(task.appointmentDate!, index);
    return {
      ...task,
      appointmentDate: day,
      weekday: weekdayOfDay(day),
      time: index === 0 ? task.time : "00:00",
      duration: Math.min(DAY, end - index * DAY) - (index === 0 ? start : 0),
      span: { index, count },
    };
  });
}

/** Dernier jour d'un rendez-vous. */
export function lastDay(task: Dated): string {
  return addDays(task.appointmentDate!, Math.max(0, Math.ceil((minutesOf(task.time) + task.duration) / DAY) - 1));
}

/** « Rendez-vous » ou « Événement ». */
export const datedKind = (task: Pick<Task, "isEvent">) => (task.isEvent ? "Événement" : "Rendez-vous");

/** Durée d'une journée entière, du premier au dernier jour compris. */
export const wholeDaysBetween = (first: string, last: string) => minutesBetween({ day: first, time: "00:00" }, { day: last, time: "00:00" }) + DAY;

/** « jour 2/3 » */
export const spanLabel = (span: DaySpan) => `jour ${span.index + 1}/${span.count}`;

/** Colonne de l'heure sur plusieurs jours : « 09:00 début », « Jour 2 sur 3 », « 18:00 fin ». */
export function spanTimes(task: Pick<Task, "time" | "duration"> & { span: DaySpan }): { main: string; sub: string } {
  const { index, count } = task.span;
  if (index === 0) return { main: task.time, sub: "début" };
  // Fin à minuit pile : « 00:00 ».
  if (index === count - 1) return { main: clock(task.duration % DAY), sub: "fin" };
  return { main: `Jour ${index + 1}`, sub: `sur ${count}` };
}

/** Ce qui a lieu ce jour-là de cette semaine, dans l'ordre de l'heure. */
export function tasksOn<T extends Dated & Pick<Task, "weekday">>(tasks: T[], weekday: Weekday, week: string): (T & { span?: DaySpan })[] {
  const day = addDays(week, weekday);
  return tasks
    .flatMap((t) => splitDays(t))
    .filter((t) => (t.appointmentDate ? t.appointmentDate === day : t.weekday === weekday))
    .sort((a, b) => a.time.localeCompare(b.time));
}

/** « 3 déc. » */
export function shortDate(day: string): string {
  const d = parseDay(day);
  return `${d.getDate()} ${MONTHS[d.getMonth()]}`;
}

/** « jeu. 3 déc. » */
export function appointmentDayLabel(day: string): string {
  return `${DAYS[weekdayOfDay(day)]} ${shortDate(day)}`;
}

/** « Cette semaine », « Semaine prochaine », « Semaine dernière » ou « Semaine du 23 nov. » */
export function weekTitle(week: string, current: string = weekKey()): string {
  if (week === current) return "Cette semaine";
  if (week === shiftWeek(current, 1)) return "Semaine prochaine";
  if (week === shiftWeek(current, -1)) return "Semaine dernière";
  return `Semaine du ${shortDate(week)}`;
}

/** « 16 – 22 nov. » ou « 30 nov. – 6 déc. » */
export function weekRange(week: string): string {
  const start = parseDay(week);
  const end = parseDay(addDays(week, 6));
  return start.getMonth() === end.getMonth() ? `${start.getDate()} – ${shortDate(addDays(week, 6))}` : `${shortDate(week)} – ${shortDate(addDays(week, 6))}`;
}
