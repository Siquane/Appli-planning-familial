import { customReminder, datedReminderMoment, durationLabel, fitsAllDay, isReminderCode, reminderContent, reminderLabel, taskReminders, weeklyReminderMoment } from "../taskReminders";

describe("taskReminders", () => {
  it("reads the labels like a person would say them", () => {
    expect(reminderLabel("m10")).toBe("10 min avant");
    expect(reminderLabel("m60")).toBe("1 h avant");
    expect(reminderLabel("m90")).toBe("1 h 30 avant");
    expect(reminderLabel("m2880")).toBe("2 jours avant");
    expect(reminderLabel("m1560")).toBe("1 jour et 2 h avant");
    expect(reminderLabel("eve")).toBe("La veille à 20 h");
    expect(reminderLabel("morning")).toBe("Le matin à 8 h");
    expect(durationLabel(45)).toBe("45 min");
  });

  it("turns a typed delay into a code, within limits", () => {
    expect(customReminder(45, "min")).toBe("m45");
    expect(customReminder(3, "h")).toBe("m180");
    expect(customReminder(2, "j")).toBe("m2880");
    expect(customReminder(0, "min")).toBeNull();
    expect(customReminder(31, "j")).toBeNull();
    expect(isReminderCode("bientot")).toBe(false);
  });

  it("falls back on the old single reminder", () => {
    expect(taskReminders({ reminder: true, remind: null, appointmentDate: null })).toEqual(["m10"]);
    expect(taskReminders({ reminder: false, remind: "hour", appointmentDate: "2026-12-03" })).toEqual(["m60"]);
    expect(taskReminders({ reminders: ["eve"], reminder: true, remind: null, appointmentDate: null })).toEqual(["eve"]);
  });

  it("places weekly moments, across days and weeks", () => {
    expect(weeklyReminderMoment(2, "09:00", "m10")).toEqual({ weekday: 2, hour: 8, minute: 50 });
    expect(weeklyReminderMoment(0, "00:05", "m10")).toEqual({ weekday: 6, hour: 23, minute: 55 });
    expect(weeklyReminderMoment(0, "17:30", "eve")).toEqual({ weekday: 6, hour: 20, minute: 0 });
    expect(weeklyReminderMoment(3, "17:30", "morning")).toEqual({ weekday: 3, hour: 8, minute: 0 });
    // Le matin à 8 h n'a pas de sens pour une tâche à 7 h.
    expect(weeklyReminderMoment(3, "07:00", "morning")).toBeNull();
    expect(weeklyReminderMoment(3, "07:00", "m10080")).toBeNull();
  });

  it("places dated moments and skips past ones", () => {
    const now = new Date(2026, 10, 18, 15, 0);
    expect(datedReminderMoment("2026-12-03", "14:30", "m2880", now)).toEqual(new Date(2026, 11, 1, 14, 30));
    expect(datedReminderMoment("2026-11-18", "15:30", "m60", now)).toBeNull();
  });

  it("all-day events: at 8 in the morning, or the eve", () => {
    const now = new Date(2026, 10, 18, 15, 0);
    const at = (code: string) => datedReminderMoment("2026-12-03", "00:00", code, now, true);
    expect(at("morning")).toEqual(new Date(2026, 11, 3, 8));
    expect(at("eve")).toEqual(new Date(2026, 11, 2, 20));
    expect(at("m2880")).toEqual(new Date(2026, 11, 1, 8));
    expect(["morning", "eve", "m2880", "m60"].map(fitsAllDay)).toEqual([true, true, true, false]);
    expect(reminderContent({ title: "Noël", time: "00:00", location: "", memberIds: [], allDay: true }, "eve").body).toBe("Toute la journée");
  });

  it("writes the notification: what and when, then time, place and who", () => {
    const members = [{ id: "m1", name: "Jules Martin" }] as never;
    const t = { title: "Piano", time: "17:30", location: "", memberIds: ["m1"] };
    expect(reminderContent(t, "m10", members)).toEqual({ title: "Piano dans 10 min", body: "À 17:30 · Jules" });
    expect(reminderContent({ ...t, location: "Conservatoire" }, "morning")).toEqual({ title: "Piano aujourd'hui", body: "À 17:30 · Conservatoire" });
  });
});
