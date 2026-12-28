import type { Member, Task, Weekday } from "../api/types";
import { whoLabel } from "../widgets/snapshot";
import { EVE_REMINDER_TIME, parseDay } from "./appointments";

// Rappels d'une tâche : plusieurs moments, enregistrés avec la tâche (le
// serveur vérifie les mêmes codes, `server/src/lib/taskReminders.ts`) :
// « m<N> » = N minutes avant, « eve » = la veille à 20 h, « morning » = le
// matin même à 8 h.

export type ReminderCode = string;

export const MAX_REMINDERS = 5;
export const MAX_REMINDER_MINUTES = 30 * 24 * 60;
export const MORNING_REMINDER_TIME = "08:00";

/** Les choix tout prêts, dans l'ordre où ils s'affichent. */
export const REMINDER_PRESETS: ReminderCode[] = ["m5", "m10", "m15", "m30", "m60", "m120", "eve", "morning"];

/** Pour une journée entière : pas d'heure de début, donc pas de minutes ni d'heures avant. */
export const ALL_DAY_PRESETS: ReminderCode[] = ["morning", "eve", "m2880", "m10080"];
export const fitsAllDay = (code: ReminderCode) => code === "eve" || code === "morning" || Number(code.slice(1)) % 1440 === 0;

export type ReminderUnit = "min" | "h" | "j";
const UNIT_MINUTES: Record<ReminderUnit, number> = { min: 1, h: 60, j: 24 * 60 };

export function isReminderCode(code: string): boolean {
  if (code === "eve" || code === "morning") return true;
  const m = /^m(\d{1,5})$/.exec(code);
  return !!m && Number(m[1]) >= 1 && Number(m[1]) <= MAX_REMINDER_MINUTES;
}

/** Code d'un délai tapé à la main (« Autre »), ou null s'il n'est pas valable. */
export function customReminder(amount: number, unit: ReminderUnit): ReminderCode | null {
  if (!Number.isInteger(amount) || amount < 1) return null;
  const code = `m${amount * UNIT_MINUTES[unit]}`;
  return isReminderCode(code) ? code : null;
}

/** « 10 min », « 1 h », « 1 h 30 », « 2 jours », « 1 jour et 2 h ». */
export function durationLabel(minutes: number): string {
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  const mins = minutes % 60;
  const parts: string[] = [];
  if (days) parts.push(`${days} jour${days > 1 ? "s" : ""}`);
  if (hours) parts.push(days || !mins ? `${hours} h` : `${hours} h ${String(mins).padStart(2, "0")}`);
  if (mins && (days || !hours)) parts.push(`${mins} min`);
  return parts.join(" et ");
}

/** Étiquette d'un rappel dans la fiche : « 10 min avant », « La veille à 20 h ». */
export function reminderLabel(code: ReminderCode): string {
  if (code === "eve") return "La veille à 20 h";
  if (code === "morning") return "Le matin à 8 h";
  return `${durationLabel(Number(code.slice(1)))} avant`;
}

/** Rappels d'une tâche, aussi pour une tâche gardée d'avant (anciens champs). */
export function taskReminders(task: Pick<Task, "reminders" | "reminder" | "remind" | "appointmentDate">): ReminderCode[] {
  if (Array.isArray(task.reminders)) return task.reminders.filter(isReminderCode);
  if (task.appointmentDate) return task.remind === "hour" ? ["m60"] : task.remind === "eve" ? ["eve"] : [];
  return task.reminder ? ["m10"] : [];
}

const minutesOf = (time: string) => {
  const [h, m] = time.split(":").map(Number);
  return h * 60 + m;
};

/** Minutes entre le moment du rappel et le début de la tâche. */
function leadMinutes(code: ReminderCode, time: string): number {
  if (code === "eve") return minutesOf(time) + 24 * 60 - minutesOf(EVE_REMINDER_TIME);
  if (code === "morning") return minutesOf(time) - minutesOf(MORNING_REMINDER_TIME);
  return Number(code.slice(1));
}

const WEEK = 7 * 24 * 60;

/**
 * Moment d'un rappel chaque semaine (tâche de la semaine type). Null quand il
 * n'a pas de sens : « le matin » pour une tâche avant 8 h, ou plus d'une
 * semaine avant.
 */
export function weeklyReminderMoment(weekday: Weekday, time: string, code: ReminderCode): { weekday: Weekday; hour: number; minute: number } | null {
  const lead = leadMinutes(code, time);
  if (lead <= 0 || lead >= WEEK) return null;
  const at = (((weekday * 1440 + minutesOf(time) - lead) % WEEK) + WEEK) % WEEK;
  return { weekday: Math.floor(at / 1440) as Weekday, hour: Math.floor((at % 1440) / 60), minute: at % 60 };
}

/** Moment d'un rappel de rendez-vous (date précise), ou null s'il est passé. */
export function datedReminderMoment(day: string, time: string, code: ReminderCode, now: Date = new Date(), allDay = false): Date | null {
  // Journée entière : « le matin » part à 8 h le jour même, « 2 jours avant » à 8 h deux jours avant.
  const lead = !allDay || code === "eve" ? leadMinutes(code, time) : (code === "morning" ? 0 : Number(code.slice(1))) - minutesOf(MORNING_REMINDER_TIME);
  if (lead <= 0 && !allDay) return null;
  const start = parseDay(day);
  start.setHours(0, minutesOf(time), 0, 0);
  const at = new Date(start.getTime() - lead * 60_000);
  return at > now ? at : null;
}

/** Texte de la notification : « Piano dans 10 min », puis « À 17:30 · Jules ». */
export function reminderContent(task: Pick<Task, "title" | "time" | "location" | "memberIds" | "allDay">, code: ReminderCode, members: Member[] = []): { title: string; body: string } {
  const when = code === "eve" ? "demain" : code === "morning" ? "aujourd'hui" : `dans ${durationLabel(Number(code.slice(1)))}`;
  const who = whoLabel(task.memberIds ?? [], members);
  const where = task.location?.trim();
  return { title: `${task.title} ${when}`, body: [task.allDay ? "Toute la journée" : `À ${task.time}`, where, who].filter(Boolean).join(" · ") };
}
