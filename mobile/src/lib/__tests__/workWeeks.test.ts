import { applyWorkWeeks, applyWorkWeeksAhead, changesSummary, defaultGroups, realTask, weekChanges, weekDays, workMinutes, workTaskGroups } from "../workWeeks";
import type { Task, WorkWeek } from "../../api/types";

const t = (over: Partial<Task>): Task => ({ ...({ id: "x", title: "Bureau", category: "Travail", appointmentDate: null, time: "09:00", duration: 510, weekday: 0, memberIds: ["m1"], seriesId: null, holidayMode: "auto" } as unknown as Task), ...over });
const WORK = { days: [0, 1], start: "09:00", end: "17:30" };
// Lundi 4 janvier 2027.
const WEEK: WorkWeek = { week: "2027-01-04", mine: true, taskIds: ["mon", "tue"], changes: [{ day: 0, start: "08:00", end: "12:00" }, { day: 1, start: null, end: null }, { day: 5, start: "10:00", end: "14:30" }] };
const TASKS = [t({ id: "mon" }), t({ id: "tue", weekday: 1 }), t({ id: "autre", weekday: 1, category: "Maison" })];
const shown = (tasks: Task[]) => tasks.map((x) => `${x.id} ${x.weekday} ${x.time} ${x.duration}`).sort();

describe("workWeeks", () => {
  it("changes that week only", () => {
    expect(shown(applyWorkWeeks(TASKS, [WEEK], "2027-01-04"))).toEqual(["autre 1 09:00 510", "mon 0 08:00 240", "mon~5 5 10:00 270"]);
    expect(applyWorkWeeks(TASKS, [WEEK], "2027-01-11")).toEqual(TASKS);
  });

  it("reminders follow each day's next date", () => {
    // Mardi 29 décembre : le prochain lundi est dans la semaine spéciale, le prochain mardi est aujourd'hui.
    expect(shown(applyWorkWeeksAhead(TASKS, [WEEK], new Date(2026, 11, 29, 9)))).toEqual(["autre 1 09:00 510", "mon 0 08:00 240", "tue 1 09:00 510"]);
    // Mardi 5 janvier : le lundi suivant est revenu à la normale, mardi et samedi sont encore spéciaux.
    expect(shown(applyWorkWeeksAhead(TASKS, [WEEK], new Date(2027, 0, 5, 9)))).toEqual(["autre 1 09:00 510", "mon 0 09:00 510", "mon~5 5 10:00 270"]);
  });

  it("keeps only the days that differ from the usual hours", () => {
    const days = weekDays(WORK, WEEK.changes);
    expect(days[0]).toEqual({ on: true, start: "08:00", end: "12:00" });
    expect(days[1].on).toBe(false);
    expect(weekChanges(WORK, days)).toEqual(WEEK.changes);
    expect(weekChanges(WORK, weekDays(WORK))).toEqual([]);
    expect(changesSummary(WEEK.changes)).toBe("Lun 08:00–12:00, Mar pas de travail, Sam 10:00–14:30");
    expect(workMinutes("22:00", "06:00")).toBe(480);
  });

  it("finds the real task behind an added day", () => {
    expect(realTask("abc~5")).toEqual({ id: "abc", weekday: 5 });
    expect(realTask("abc")).toEqual({ id: "abc", weekday: null });
  });

  it("ticks the signed-in person's own work tasks", () => {
    const groups = workTaskGroups([t({ id: "a", seriesId: "s1" }), t({ id: "b", weekday: 1, seriesId: "s1" }), t({ id: "c", memberIds: ["m2"] }), t({ id: "d", appointmentDate: "2027-01-04" })]);
    expect(groups.map((g) => g.tasks.map((x) => x.id))).toEqual([["a", "b"], ["c"]]);
    const members = [{ id: "m1", name: "Anaïs" }, { id: "m2", name: "Paul" }];
    expect(defaultGroups(groups, members, "Anais Dupont")).toEqual(["s1"]);
    expect(defaultGroups(groups, members, "Inconnu")).toEqual([]);
    expect(defaultGroups(groups, members, "Anais", ["c"])).toEqual([groups[1].key]);
  });
});
