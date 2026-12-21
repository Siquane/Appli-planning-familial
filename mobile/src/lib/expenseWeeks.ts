import { fromDayString, toDayString, shortDay } from "./money";

// Dépenses du mois rangées par semaine (du lundi au dimanche), la plus récente
// en premier, pour que la liste garde des repères quand elle s'allonge.

export interface ExpenseWeek<T> {
  /** Lundi de la semaine, "2026-12-14". */
  start: string;
  title: string;
  items: T[];
}

function mondayOf(day: string): string {
  const d = fromDayString(day);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return toDayString(d);
}

export function groupByWeek<T extends { date: string }>(items: T[], today: string): ExpenseWeek<T>[] {
  const thisWeek = mondayOf(today);
  const groups = new Map<string, T[]>();
  for (const item of [...items].sort((a, b) => b.date.localeCompare(a.date))) {
    const start = mondayOf(item.date.slice(0, 10));
    groups.set(start, [...(groups.get(start) ?? []), item]);
  }
  return [...groups.entries()]
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([start, list]) => ({ start, title: start === thisWeek ? "Cette semaine" : `Semaine du ${shortDay(start)}`, items: list }));
}
