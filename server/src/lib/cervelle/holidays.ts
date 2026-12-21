import { addDays, daysBetween } from "./days";

// Mode vacances de Cervelle. Pendant les vacances, la série est à l'abri :
// un jour sans révision ne la casse pas et n'use pas de gel, mais un jour
// travaillé la fait quand même grandir. Les vacances viennent des vacances
// scolaires de la zone de la famille (si le parent ne les a pas coupées pour
// cet enfant) et des jours que le parent ajoute (voyage, pont, maladie).
// Cervelle s'habille selon le type de vacances.

export interface HolidayPeriod {
  name: string;
  /** Premier et dernier jour sans école (« AAAA-MM-JJ », Europe/Paris). */
  start: string;
  end: string;
  /** « zone » : vacances scolaires ; « parent » : jours ajoutés par un parent. */
  source: "zone" | "parent";
}

export type HolidayKind = "toussaint" | "noel" | "hiver" | "printemps" | "ete" | "pont" | "autre";

/** Le type de vacances, d'après son nom (« Vacances de Noël », « Pont de l'Ascension »…). */
export function holidayKind(name: string): HolidayKind {
  const n = name.toLowerCase();
  if (n.includes("toussaint")) return "toussaint";
  if (n.includes("noël") || n.includes("noel")) return "noel";
  if (n.includes("hiver")) return "hiver";
  if (n.includes("printemps") || n.includes("pâques") || n.includes("paques")) return "printemps";
  if (/(^|[^a-zà-ÿ])(été|ete)([^a-zà-ÿ]|$)/.test(n) || n.includes("grandes vacances")) return "ete";
  if (n.includes("pont") || n.includes("ascension")) return "pont";
  return "autre";
}

/**
 * La tenue de Cervelle pour chaque type de vacances (ids de la boutique, un par
 * emplacement). Juste pour l'affichage : l'enfant ne les reçoit pas.
 */
export const HOLIDAY_OUTFITS: Record<HolidayKind, string[]> = {
  toussaint: ["citrouille", "foulard", "foret"],
  noel: ["bonnet_noel", "echarpe_noel", "sucre_orge", "neige"],
  hiver: ["soleil", "foulard", "neige"],
  printemps: ["couronne_feuilles", "collier", "ailes_papillon", "foret"],
  ete: ["paille", "soleil", "bouee", "glace", "plage"],
  pont: ["paille", "collier"],
  autre: ["soleil", "ballon"],
};

/** Ce que l'enfant porte, avec la tenue de vacances par-dessus (elle prend la place de ses emplacements). */
export function dressForHoliday(equipped: string[], outfit: string[], slotOf: (id: string) => string | undefined): string[] {
  const taken = new Set(outfit.map(slotOf));
  return [...equipped.filter((id) => !taken.has(slotOf(id))), ...outfit];
}

/** Jours de vacances (série à l'abri) entre `from` et `to` inclus, triés. */
export function shelteredDays(periods: HolidayPeriod[], from: string, to: string): string[] {
  const days = new Set<string>();
  for (const p of periods) {
    const a = p.start > from ? p.start : from;
    const b = p.end < to ? p.end : to;
    for (let d = a; d <= b; d = addDays(d, 1)) days.add(d);
  }
  return [...days].sort();
}

/** Les périodes qui se touchent (Noël puis trois jours ajoutés) n'en font qu'une, au nom de la première. */
export function mergePeriods(periods: HolidayPeriod[]): HolidayPeriod[] {
  const sorted = [...periods].sort((a, b) => a.start.localeCompare(b.start) || b.end.localeCompare(a.end));
  const out: HolidayPeriod[] = [];
  for (const p of sorted) {
    const last = out[out.length - 1];
    if (last && p.start <= addDays(last.end, 1)) {
      if (p.end > last.end) last.end = p.end;
    } else out.push({ ...p });
  }
  return out;
}

/** Jours avant la rentrée où Cervelle prévient (« Lundi, c'est la rentrée »). */
export const BACK_NOTICE_DAYS = 2;
/** Jours après la rentrée où l'enfant voit sa carte postale des vacances. */
export const POSTCARD_DAYS = 3;
/** Jours avant les vacances où Cervelle les annonce. */
export const SOON_DAYS = 3;

export interface HolidayState {
  /** Les vacances en cours, ou null. */
  current: (HolidayPeriod & { kind: HolidayKind; outfit: string[]; daysLeft: number }) | null;
  /** Les prochaines vacances si elles commencent dans SOON_DAYS jours au plus. */
  soon: (HolidayPeriod & { inDays: number }) | null;
  /** Les vacances finies depuis POSTCARD_DAYS jours au plus (carte postale). */
  ended: HolidayPeriod | null;
}

export function holidayState(periods: HolidayPeriod[], today: string): HolidayState {
  const merged = mergePeriods(periods);
  const cur = merged.find((p) => p.start <= today && today <= p.end) ?? null;
  const next = merged.find((p) => p.start > today) ?? null;
  const ended = [...merged].reverse().find((p) => p.end < today) ?? null;
  const kind = cur ? holidayKind(cur.name) : null;
  return {
    current: cur && kind ? { ...cur, kind, outfit: HOLIDAY_OUTFITS[kind], daysLeft: daysBetween(today, cur.end) } : null,
    soon: !cur && next && daysBetween(today, next.start) <= SOON_DAYS ? { ...next, inDays: daysBetween(today, next.start) } : null,
    ended: !cur && ended && daysBetween(ended.end, today) <= POSTCARD_DAYS ? ended : null,
  };
}
