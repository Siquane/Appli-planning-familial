import type { SchoolHoliday, Task } from "../api/types";
import { addDays, dayKey, parseDay, shortDate } from "./appointments";

// Le bandeau « vacances » du planning pour un jour donné.

const DAY_NAMES = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];

export interface HolidayBanner {
  title: string;
  detail: string;
  /** true pendant les vacances, false la veille (dernier jour d'école). */
  during: boolean;
}

/** Le haut du planning, une information par ligne : vacances puis anniversaire, ou le détail des vacances seules. */
export function bannerLines(banner: HolidayBanner | null, birthday: string | null): string[] {
  if (!banner) return birthday ? [birthday] : [];
  return [banner.title, birthday ?? banner.detail];
}

/** À l'écran, « dans 7 jours » devient « dans 7 j » (insécable) pour tenir sur une ligne ; la lecture à voix haute garde la phrase entière. */
export function shortDays(line: string): string {
  return line.replace(/dans (\d+) jours$/, "dans\u00a0$1\u00a0j");
}

/** « vacances de Noël » au milieu d'une phrase. */
function lower(name: string): string {
  return name.charAt(0).toLowerCase() + name.slice(1);
}

export function holidayBanner(holidays: SchoolHoliday[], day: string): HolidayBanner | null {
  const now = holidays.find((h) => h.start <= day && day <= h.end);
  if (now) {
    const back = addDays(now.end, 1);
    return {
      title: now.name,
      detail: `Rentrée ${DAY_NAMES[parseDay(back).getDay()]} ${shortDate(back)}`,
      during: true,
    };
  }
  // Dernier jour d'école : un jour de semaine, et seul le week-end le sépare des vacances.
  const wd = parseDay(day).getDay();
  if (wd === 0 || wd === 6) return null;
  const next = holidays.find((h) => {
    if (h.start <= day) return false;
    for (let d = addDays(day, 1); d < h.start; d = addDays(d, 1)) {
      const w = parseDay(d).getDay();
      if (w !== 0 && w !== 6) return false;
    }
    return true;
  });
  return next ? { title: "Dernier jour d'école", detail: `Les ${lower(next.name)} commencent ce soir`, during: false } : null;
}

// Notifications : la veille des vacances et la veille de la rentrée, à 18 h.
export const HOLIDAY_NOTIFY_HOUR = 18;
export const HOLIDAY_ID_PREFIX = "holiday:";

export interface HolidayNotification {
  identifier: string;
  date: Date;
  title: string;
  body: string;
  /** Écran ouvert quand on touche la notification. */
  url: string;
}

/** Les prochaines notifications (4 au plus), dans le futur seulement. */
export function holidayNotifications(holidays: SchoolHoliday[], now: Date = new Date()): HolidayNotification[] {
  const at = (day: string) => {
    const d = parseDay(day);
    d.setHours(HOLIDAY_NOTIFY_HOUR, 0, 0, 0);
    return d;
  };
  const out: HolidayNotification[] = [];
  for (const h of holidays) {
    const back = addDays(h.end, 1);
    out.push({ identifier: `${HOLIDAY_ID_PREFIX}start:${h.start}`, date: at(addDays(h.start, -1)), title: "Vacances demain", body: `Les ${lower(h.name)} commencent demain. Touche ici pour régler tes tâches pendant les vacances.`, url: "/holiday-tasks" });
    out.push({ identifier: `${HOLIDAY_ID_PREFIX}back:${back}`, date: at(h.end), title: "Rentrée demain", body: `Pense à préparer les cartables pour ${DAY_NAMES[parseDay(back).getDay()]} ${shortDate(back)}`, url: "/home" });
  }
  return out.filter((n) => n.date > now).sort((a, b) => a.date.getTime() - b.date.getTime()).slice(0, 4);
}

// ---------------------------------------------------------------------------
// Mode vacances des tâches.

type HolidayTask = Pick<Task, "category" | "appointmentDate" | "time" | "holidayMode" | "holidayTime">;

/** Ce que devient la tâche pendant les vacances (« auto » : École et Sport suspendus, le reste gardé). */
export function holidayEffect(task: HolidayTask): "keep" | "off" | "shift" {
  // Un rendez-vous a une date précise : on ne le touche pas.
  if (task.appointmentDate) return "keep";
  const mode = task.holidayMode ?? "auto";
  if (mode === "auto") return task.category === "École" || task.category === "Sport" ? "off" : "keep";
  if (mode === "shift") return task.holidayTime ? "shift" : "keep";
  return mode;
}

/** Les tâches d'un jour de vacances : sans les suspendues, à l'heure des vacances pour les décalées. */
export function applyHolidayMode<T extends HolidayTask>(tasks: T[]): T[] {
  return tasks
    .filter((t) => holidayEffect(t) !== "off")
    .map((t) => (holidayEffect(t) === "shift" ? { ...t, time: t.holidayTime! } : t))
    .sort((a, b) => a.time.localeCompare(b.time));
}

/** Vrai si `day` (« AAAA-MM-JJ ») est un jour de vacances. */
export function isHoliday(holidays: SchoolHoliday[], day: string): boolean {
  return holidays.some((h) => h.start <= day && day <= h.end);
}

/**
 * Pour les rappels, récaps et widgets (qui se répètent chaque semaine) : chaque
 * tâche suit le mode vacances si son prochain jour (aujourd'hui compris) est un
 * jour de vacances. La veille de la rentrée, les tâches du lundi reviennent.
 */
export function applyHolidayModeAhead<T extends HolidayTask & Pick<Task, "weekday">>(tasks: T[], holidays: SchoolHoliday[], now: Date = new Date()): T[] {
  if (!holidays.length) return tasks;
  const today = dayKey(now);
  const todayWd = (now.getDay() + 6) % 7;
  return tasks.flatMap((t) => {
    if (t.appointmentDate) return [t];
    const next = addDays(today, (t.weekday - todayWd + 7) % 7);
    if (!isHoliday(holidays, next)) return [t];
    const effect = holidayEffect(t);
    if (effect === "off") return [];
    return [effect === "shift" ? { ...t, time: t.holidayTime! } : t];
  });
}

/** « 07:30 » + 2 h → « 09:30 » (jamais après 23:59). */
export function shiftTime(time: string, minutes: number): string {
  const [h, m] = time.split(":").map(Number);
  const total = Math.min(h * 60 + m + minutes, 23 * 60 + 59);
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

/** Le choix montré dans « Tâches pendant les vacances ». */
export type HolidayChoice = "keep" | "plus2" | "off" | "other";
export function holidayChoice(task: HolidayTask): HolidayChoice {
  const effect = holidayEffect(task);
  if (effect !== "shift") return effect;
  return task.holidayTime === shiftTime(task.time, 120) ? "plus2" : "other";
}

/** Ce qu'il faut enregistrer pour un choix. */
export function holidayPatch(task: Pick<Task, "time">, choice: Exclude<HolidayChoice, "other">): Pick<Task, "holidayMode" | "holidayTime"> {
  if (choice === "plus2") return { holidayMode: "shift", holidayTime: shiftTime(task.time, 120) };
  return { holidayMode: choice, holidayTime: null };
}
