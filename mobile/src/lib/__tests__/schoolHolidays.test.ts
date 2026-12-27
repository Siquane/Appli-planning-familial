import { applyHolidayMode, applyHolidayModeAhead, holidayBanner, holidayEffect, holidayNotifications, isHoliday } from "../schoolHolidays";
import type { Task } from "../../api/types";

const HOLIDAYS = [
  { name: "Vacances de Noël", start: "2026-12-19", end: "2027-01-03" },
  { name: "Pont de l'Ascension", start: "2027-05-06", end: "2027-05-09" },
];

describe("holidayBanner", () => {
  it("shows the holiday and the day school starts again", () => {
    expect(holidayBanner(HOLIDAYS, "2026-12-21")).toEqual({ title: "Vacances de Noël", detail: "Rentrée lundi 4 janv.", during: true });
    expect(holidayBanner(HOLIDAYS, "2027-01-03")?.during).toBe(true);
    expect(holidayBanner(HOLIDAYS, "2027-01-04")).toBeNull();
  });

  it("flags the last school day before the holidays", () => {
    // Vendredi 18 décembre : les vacances commencent samedi.
    expect(holidayBanner(HOLIDAYS, "2026-12-18")).toEqual({ title: "Dernier jour d'école", detail: "Les vacances de Noël commencent ce soir", during: false });
    expect(holidayBanner(HOLIDAYS, "2026-12-17")).toBeNull();
    // Mercredi 5 mai, veille du pont (jeudi).
    expect(holidayBanner(HOLIDAYS, "2027-05-05")?.title).toBe("Dernier jour d'école");
  });
});

describe("holidayNotifications", () => {
  it("plans the eve of the holidays and of the return, in the future only", () => {
    const n = holidayNotifications(HOLIDAYS, new Date(2026, 11, 18, 19));
    expect(n.map((x) => x.identifier)).toEqual(["holiday:back:2027-01-04", "holiday:start:2027-05-06", "holiday:back:2027-05-10"]);
    expect(n[0].date).toEqual(new Date(2027, 0, 3, 18));
    expect(n[0].body).toBe("Pense à préparer les cartables pour lundi 4 janv.");
    expect(holidayNotifications(HOLIDAYS, new Date(2026, 11, 1))[0]).toMatchObject({ title: "Vacances demain", body: "Les vacances de Noël commencent demain. Profites-en bien !" });
  });
});

describe("holiday mode of tasks", () => {
  const t = (over: Partial<Task>): Task => ({ ...({ id: "x", title: "T", category: "Maison", appointmentDate: null, time: "08:00", holidayMode: "auto", holidayTime: null } as unknown as Task), ...over });

  it("suspends school tasks by default and keeps the rest", () => {
    expect(holidayEffect(t({ category: "École" }))).toBe("off");
    expect(holidayEffect(t({}))).toBe("keep");
    expect(holidayEffect(t({ category: "Sport" }))).toBe("off");
    expect(holidayEffect(t({ category: "École", holidayMode: "keep" }))).toBe("keep");
    expect(holidayEffect(t({ category: "École", appointmentDate: "2026-12-22" }))).toBe("keep");
    expect(holidayEffect(t({ holidayMode: "shift" }))).toBe("keep");
  });

  it("drops suspended tasks and moves shifted ones, in time order", () => {
    const out = applyHolidayMode([t({ id: "a", time: "07:00", holidayMode: "shift", holidayTime: "09:30" }), t({ id: "b", category: "École" }), t({ id: "c", time: "09:00" })]);
    expect(out.map((x) => [x.id, x.time])).toEqual([["c", "09:00"], ["a", "09:30"]]);
    expect(isHoliday(HOLIDAYS, "2026-12-25")).toBe(true);
  });
});

describe("applyHolidayModeAhead", () => {
  const t = (over: Partial<Task>): Task => ({ ...({ id: "x", title: "T", category: "École", appointmentDate: null, time: "08:30", weekday: 0, holidayMode: "auto", holidayTime: null } as unknown as Task), ...over });
  it("follows each task's next day: school is back on the eve of the return", () => {
    const tasks = [t({ id: "mon", weekday: 0 }), t({ id: "sun", weekday: 6 })];
    // Dimanche 3 janvier 2027, dernier jour des vacances : lundi est la rentrée.
    expect(applyHolidayModeAhead(tasks, HOLIDAYS, new Date(2027, 0, 3, 18)).map((x) => x.id)).toEqual(["mon"]);
    // Mardi 22 décembre : le lundi suivant est encore en vacances.
    expect(applyHolidayModeAhead(tasks, HOLIDAYS, new Date(2026, 11, 22))).toEqual([]);
  });
});
