import { addDays, appointmentDayLabel, appointmentEnd, lastDay, minutesBetween, shiftWeek, spanTimes, splitDays, tasksOn, weekdayOfDay, weekOfDay, weekRange, weekTitle } from "../appointments";

const t = (over: Partial<{ appointmentDate: string | null; weekday: 0 | 1 | 2 | 3 | 4 | 5 | 6; time: string; duration: number }>) => ({ appointmentDate: null, weekday: 0 as const, time: "08:00", duration: 30, ...over });

describe("weeks", () => {
  it("finds the Monday and weekday of a date", () => {
    expect(weekOfDay("2026-12-03")).toBe("2026-11-30");
    expect(weekdayOfDay("2026-12-03")).toBe(3);
    expect(weekdayOfDay("2026-12-06")).toBe(6);
    expect(addDays("2026-11-30", 7)).toBe("2026-12-07");
    expect(shiftWeek("2026-11-16", -1)).toBe("2026-11-09");
  });

  it("names the week", () => {
    expect(weekTitle("2026-11-16", "2026-11-16")).toBe("Cette semaine");
    expect(weekTitle("2026-11-23", "2026-11-16")).toBe("Semaine prochaine");
    expect(weekTitle("2026-11-09", "2026-11-16")).toBe("Semaine dernière");
    expect(weekTitle("2026-11-30", "2026-11-16")).toBe("Semaine du 30 nov.");
    expect(weekRange("2026-11-16")).toBe("16 – 22 nov.");
    expect(weekRange("2026-11-30")).toBe("30 nov. – 6 déc.");
    expect(appointmentDayLabel("2026-12-03")).toBe("jeu. 3 déc.");
  });
});

describe("tasksOn", () => {
  it("shows weekly tasks every week and an appointment only in its own week", () => {
    const weekly = t({ weekday: 3, time: "18:00" });
    const rdv = t({ weekday: 3, time: "14:30", appointmentDate: "2026-12-03" });
    expect(tasksOn([weekly, rdv], 3, "2026-11-30")).toEqual([rdv, weekly]);
    expect(tasksOn([weekly, rdv], 3, "2026-11-23")).toEqual([weekly]);
    expect(tasksOn([weekly, rdv], 3, "2026-12-07")).toEqual([weekly]);
  });

  it("shows an appointment on each of its days, across two weeks", () => {
    // Du sam. 2 janv. 9 h au lun. 4 janv. 18 h.
    const trip = t({ weekday: 5, time: "09:00", appointmentDate: "2027-01-02", duration: 2 * 1440 + 540 });
    const shown = (wd: 0 | 1 | 4 | 5 | 6, week: string) => tasksOn([trip], wd, week).map((x) => spanTimes({ ...x, span: x.span! }));
    expect(shown(4, "2026-12-28")).toEqual([]);
    expect(shown(5, "2026-12-28")).toEqual([{ main: "09:00", sub: "début" }]);
    expect(shown(6, "2026-12-28")).toEqual([{ main: "Jour 2", sub: "sur 3" }]);
    expect(shown(0, "2027-01-04")).toEqual([{ main: "18:00", sub: "fin" }]);
    expect(shown(1, "2027-01-04")).toEqual([]);
  });
});

describe("appointments over several days", () => {
  it("computes the end and the duration, whatever the clock change", () => {
    expect(appointmentEnd("2026-12-31", "09:00", 2 * 1440 + 540)).toEqual({ day: "2027-01-02", time: "18:00" });
    expect(minutesBetween({ day: "2026-12-31", time: "09:00" }, { day: "2027-01-02", time: "18:00" })).toBe(2 * 1440 + 540);
    expect(minutesBetween({ day: "2027-03-27", time: "10:00" }, { day: "2027-03-28", time: "10:00" })).toBe(1440);
    expect(minutesBetween({ day: "2026-12-31", time: "09:00" }, { day: "2026-12-31", time: "08:00" })).toBe(-60);
  });

  it("does not count the next day when it ends at midnight", () => {
    const evening = t({ time: "20:00", appointmentDate: "2026-12-31", weekday: 3, duration: 240 });
    expect(splitDays(evening)).toEqual([evening]);
    expect(lastDay(evening)).toBe("2026-12-31");
    expect(lastDay({ ...evening, duration: 300 })).toBe("2027-01-01");
  });
});
