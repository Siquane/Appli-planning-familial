import type { Task } from "../../api/types";
import { allDayRange, diffEvents, eventsToCopy, fromPhoneAllDay, phoneEventsOn, toPhoneAllDay, type CopiedEvent, type PhoneEvent } from "../phoneCalendar";

const t = (over: Partial<Task>): Task => ({ ...({ id: "x", title: "Foot", category: "Loisirs", appointmentDate: null, time: "17:00", duration: 60, weekday: 2, memberIds: [], notes: "", location: "", holidayMode: "auto" } as unknown as Task), ...over });
// Mardi 29 décembre 2026 ; la semaine commence le lundi 28.
const now = new Date(2026, 11, 29, 9);
const base = { members: [], workWeeks: [], holidays: [], copy: "all" as const, now };
const at = (m: number, d: number, h: number, min = 0, y = 2027) => new Date(y, m - 1, d, h, min);

describe("copie vers le téléphone", () => {
  it("écrit chaque tâche à sa date, 8 semaines d'avance", () => {
    const events = eventsToCopy([t({})], base);
    expect(events).toHaveLength(8);
    expect(events[0]).toMatchObject({ title: "Foot", start: at(12, 30, 17, 0, 2026), end: at(12, 30, 18, 0, 2026) });
  });

  it("suit les vacances et les semaines de travail différentes", () => {
    const holidays = [{ name: "Vacances de Noël", start: "2026-12-19", end: "2027-01-03" }] as never;
    expect(eventsToCopy([t({ category: "Sport" })], { ...base, holidays })).toHaveLength(7);
    const work = t({ id: "w", category: "Travail", weekday: 0, time: "09:00", duration: 480 });
    const workWeeks = [{ week: "2027-01-04", mine: true, taskIds: ["w"], changes: [{ day: 0, start: "22:00", end: "06:00" }] }] as never;
    // Fin après minuit : le lendemain.
    expect(eventsToCopy([work], { ...base, workWeeks })[1]).toMatchObject({ start: at(1, 4, 22), end: at(1, 5, 6) });
  });

  it("rendez-vous : une fois, d'un bout à l'autre, avec les prénoms ; les passés sont laissés", () => {
    const trip = t({ appointmentDate: "2027-03-27", time: "09:00", duration: 2 * 1440 + 60, title: "Week-end", memberIds: ["m"] });
    const members = [{ id: "m", name: "Jules Martin" }] as never;
    // Du 27 au 29 mars : le passage à l'heure d'été ne décale pas l'heure de fin.
    expect(eventsToCopy([trip, t({}), t({ appointmentDate: "2026-12-20" })], { ...base, members, copy: "appointments" })).toEqual([
      { title: "Week-end (Jules)", start: at(3, 27, 9), end: at(3, 29, 10), allDay: false, location: "", notes: "" },
    ]);
  });

  it("journée entière : de minuit à minuit, et la même chose à la relecture", () => {
    const party = t({ appointmentDate: "2027-03-27", time: "00:00", duration: 2 * 1440, isEvent: true, allDay: true, title: "Fête" });
    const [e] = eventsToCopy([party], { ...base, copy: "appointments" });
    expect(e).toMatchObject({ start: at(3, 27, 0), end: at(3, 29, 0), allDay: true });
    for (const android of [true, false]) {
      const w = toPhoneAllDay(e.start, e.end, android);
      expect(fromPhoneAllDay(w.startDate, w.endDate, android)).toEqual({ start: e.start, end: e.end });
    }
    expect(toPhoneAllDay(e.start, e.end, true).startDate.toISOString()).toBe("2027-03-27T00:00:00.000Z");
  });

  it("ne touche qu'à ce qui a changé, et enlève les doublons", () => {
    const e = (title: string, h: number): CopiedEvent => ({ title, start: at(1, 4, h), end: at(1, 4, h + 1), allDay: false, location: "", notes: "" });
    const { create, remove } = diffEvents([e("A", 8), e("B", 10)], [e("A", 8), e("A", 8), e("B", 9)]);
    expect(create).toEqual([e("B", 10)]);
    expect(remove).toEqual(expect.arrayContaining([e("A", 8), e("B", 9)]));
    expect(remove).toHaveLength(2);
  });
});

describe("rendez-vous du téléphone", () => {
  const p = (over: Partial<PhoneEvent>): PhoneEvent => ({ id: "1", title: "Dentiste", start: at(1, 5, 14).toISOString(), end: at(1, 5, 14, 30).toISOString(), allDay: false, location: "", calendar: "Perso", color: null, ...over });
  const shown = (events: PhoneEvent[], day: string) => phoneEventsOn(events, day).map((e) => `${e.time}|${e.until}`);

  it("montre chaque jour sa part", () => {
    expect(shown([p({})], "2027-01-05")).toEqual(["14:00|→ 14:30"]);
    expect(shown([p({})], "2027-01-06")).toEqual([]);
    const long = p({ start: at(1, 5, 20).toISOString(), end: at(1, 7, 10).toISOString() });
    expect(["2027-01-04", "2027-01-05", "2027-01-06", "2027-01-07", "2027-01-08"].map((d) => shown([long], d))).toEqual([[], ["20:00|début"], ["|"], ["00:00|→ 10:00"], []]);
    // Fini à minuit : rien le lendemain.
    expect(shown([p({ end: at(1, 6, 0).toISOString() })], "2027-01-06")).toEqual([]);
  });

  it("journées entières : la fin Android est le lendemain à minuit, temps universel", () => {
    const one = allDayRange(new Date("2027-01-05T00:00:00.000Z"), new Date("2027-01-06T00:00:00.000Z"), true);
    expect(one).toEqual({ start: "2027-01-05", end: "2027-01-05" });
    expect(shown([p({ ...one, allDay: true })], "2027-01-05")).toEqual(["|"]);
    expect(shown([p({ ...one, allDay: true })], "2027-01-06")).toEqual([]);
  });

  it("cache ce qui est déjà noté dans Passerelle à la même heure", () => {
    expect(phoneEventsOn([p({})], "2027-01-05", [{ title: "dentiste ", time: "14:00" }])).toEqual([]);
    expect(phoneEventsOn([p({})], "2027-01-05", [{ title: "Dentiste", time: "15:00" }])).toHaveLength(1);
  });
});
