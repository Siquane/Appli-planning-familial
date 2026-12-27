// Vacances scolaires (métropole, zones A, B, C) pour le planning.
// Source officielle : le calendrier scolaire de l'Éducation nationale
// (data.education.gouv.fr, jeu « fr-en-calendrier-scolaire »), lu par le
// serveur et gardé en mémoire 12 h. Si le site ne répond pas, on garde la
// dernière lecture réussie.

import { addDays, parisDay } from "./cervelle/days";

export const SCHOOL_ZONES = ["A", "B", "C"] as const;
export type SchoolZone = (typeof SCHOOL_ZONES)[number];

export interface SchoolHoliday {
  /** « Vacances de Noël », « Pont de l'Ascension »… */
  name: string;
  zone: SchoolZone;
  /** Premier jour sans école (« AAAA-MM-JJ »). */
  start: string;
  /** Dernier jour sans école ; la rentrée est le lendemain. */
  end: string;
}

interface RawRecord {
  description?: string;
  start_date?: string;
  end_date?: string;
  zones?: string;
  population?: string;
}

const SOURCE =
  "https://data.education.gouv.fr/api/explore/v2.1/catalog/datasets/fr-en-calendrier-scolaire/records";

/** Le nom tel qu'on l'affiche : « Vacances d'Été » → « Vacances d'été ». */
function cleanName(s: string): string {
  const t = s.trim().replace(/\s+/g, " ");
  return t.charAt(0).toUpperCase() + t.slice(1).toLowerCase().replace(/noël/, "Noël").replace(/toussaint/, "Toussaint").replace(/ascension/, "Ascension");
}

/**
 * Les lignes du jeu officiel → périodes par zone, sans doublons (une ligne par
 * académie). `start_date` est le début des vacances (minuit, heure de Paris) et
 * `end_date` le jour de la reprise : le dernier jour de vacances est la veille.
 */
export function parseRecords(records: RawRecord[]): SchoolHoliday[] {
  const seen = new Map<string, SchoolHoliday>();
  for (const r of records) {
    if (!r.description || !r.start_date || !r.end_date || !r.zones) continue;
    if (r.population === "Enseignants") continue;
    const zone = /^Zone ([ABC])$/.exec(r.zones.trim())?.[1] as SchoolZone | undefined;
    if (!zone) continue;
    const startAt = new Date(r.start_date);
    const endAt = new Date(r.end_date);
    if (isNaN(startAt.getTime()) || isNaN(endAt.getTime())) continue;
    // Un début noté « vendredi après la classe » (ex. 2025-12-19T23:00Z) tombe
    // à minuit samedi à Paris : parisDay le place bien au samedi.
    const start = parisDay(startAt);
    const end = addDays(parisDay(endAt), -1);
    if (end < start) continue;
    const name = cleanName(r.description);
    const key = `${zone}|${name}|${start}`;
    const prev = seen.get(key);
    // Deux académies peuvent différer d'un jour : on garde la plus longue.
    if (!prev || end > prev.end) seen.set(key, { name, zone, start, end });
  }
  return [...seen.values()].sort((a, b) => a.start.localeCompare(b.start) || a.zone.localeCompare(b.zone));
}

type FetchLike = (url: string) => Promise<{ ok: boolean; json: () => Promise<unknown> }>;
let fetcher: FetchLike = (url) => fetch(url);
let cache: { at: number; holidays: SchoolHoliday[] } | null = null;
const CACHE_MS = 12 * 60 * 60 * 1000;

/** Tests : remplace l'accès réseau et vide la mémoire. */
export function setSchoolHolidaysFetch(f: FetchLike) {
  fetcher = f;
  cache = null;
}

/** Toutes les périodes de l'année scolaire passée à l'an prochain (toutes zones). */
export async function allHolidays(now: Date = new Date()): Promise<SchoolHoliday[]> {
  if (cache && now.getTime() - cache.at < CACHE_MS) return cache.holidays;
  const from = addDays(parisDay(now), -400);
  const where = `zones in ("Zone A","Zone B","Zone C") and end_date >= date'${from}'`;
  const url =
    `${SOURCE}?select=description,start_date,end_date,zones,population` +
    `&group_by=description,start_date,end_date,zones,population` +
    `&where=${encodeURIComponent(where)}&limit=100`;
  const res = await fetcher(url).catch(() => null);
  if (res?.ok) {
    const data = (await res.json().catch(() => null)) as { results?: RawRecord[] } | null;
    const holidays = parseRecords(data?.results ?? []);
    if (holidays.length) {
      cache = { at: now.getTime(), holidays };
      return holidays;
    }
  }
  return cache?.holidays ?? [];
}

/** Les périodes d'une zone qui touchent [from, to]. */
export function holidaysBetween(all: SchoolHoliday[], zone: SchoolZone, from: string, to: string): SchoolHoliday[] {
  return all.filter((h) => h.zone === zone && h.end >= from && h.start <= to);
}

/** Zone de la famille (compte du créateur), ou null sans zone choisie. */
export function zoneOf(raw: string | null | undefined): SchoolZone | null {
  return (SCHOOL_ZONES as readonly string[]).includes(raw ?? "") ? (raw as SchoolZone) : null;
}

/** Jours (0 = lundi … 6 = dimanche) de la semaine `week` (lundi « AAAA-MM-JJ ») qui sont en vacances. */
export function holidayWeekdays(all: SchoolHoliday[], zone: SchoolZone, week: string): Set<number> {
  const days = new Set<number>();
  for (let d = 0; d < 7; d++) {
    const day = addDays(week, d);
    if (all.some((h) => h.zone === zone && h.start <= day && day <= h.end)) days.add(d);
  }
  return days;
}

// ---------------------------------------------------------------------------
// Mode vacances des tâches (même règle que l'appli, lib/schoolHolidays.ts).

type HolidayTask = { category: string; appointmentDate: string | null; weekday: number; time: string; holidayMode: string; holidayTime: string | null };

/** « auto » : École et Sport suspendus, le reste gardé. Un rendez-vous daté ne change pas. */
export function holidayEffect(t: Omit<HolidayTask, "weekday">): "keep" | "off" | "shift" {
  if (t.appointmentDate) return "keep";
  if (t.holidayMode === "auto") return t.category === "École" || t.category === "Sport" ? "off" : "keep";
  if (t.holidayMode === "shift") return t.holidayTime ? "shift" : "keep";
  return t.holidayMode === "off" ? "off" : "keep";
}

/** Les tâches de la semaine, une fois le mode vacances appliqué aux jours `offDays`. */
export function applyHolidayMode<T extends HolidayTask>(tasks: T[], offDays: Set<number>): T[] {
  if (!offDays.size) return tasks;
  return tasks.flatMap((t) => {
    if (!offDays.has(t.weekday)) return [t];
    const effect = holidayEffect(t);
    if (effect === "off") return [];
    return [effect === "shift" ? { ...t, time: t.holidayTime! } : t];
  });
}

/** Jours de vacances de la semaine `week` pour la famille (vide sans zone ou si le calendrier ne répond pas). */
export async function familyHolidayWeekdays(schoolZone: string | null | undefined, week: string): Promise<Set<number>> {
  const zone = zoneOf(schoolZone);
  return zone ? holidayWeekdays(await allHolidays(), zone, week) : new Set();
}
