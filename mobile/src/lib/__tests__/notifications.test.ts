// Only the pure date helpers are tested here; the native module is stubbed.
jest.mock("expo-notifications", () => ({ setNotificationHandler: jest.fn() }));

import { advanceReminderDate, advanceReminderText, appointmentNotifications, daysUntilBirthday, digestTasks, nextBirthdayOccurrence, pocketMoneyMoments, toExpoWeekday, weeklyReminders } from "../notifications";
import type { Task } from "../../api/types";

describe("toExpoWeekday", () => {
  it("maps the app's Lun..Dim convention onto Expo's Dim..Sam (1..7)", () => {
    expect(toExpoWeekday(0)).toBe(2); // Lun -> 2
    expect(toExpoWeekday(6)).toBe(1); // Dim -> 1
    expect(toExpoWeekday(5)).toBe(7); // Sam -> 7
  });
});

describe("weeklyReminders", () => {
  const t = { id: "p", title: "Piano", weekday: 2, time: "17:30", memberIds: [], location: "", appointmentDate: null, reminder: false, remind: null } as unknown as Task;

  it("one notification per chosen moment, the evening before included", () => {
    const planned = weeklyReminders([{ ...t, reminders: ["m10", "eve"] }]);
    expect(planned).toEqual([
      { identifier: "rem:p:m10", weekday: 2, hour: 17, minute: 20, title: "Piano dans 10 min", body: "À 17:30" },
      { identifier: "rem:p:eve", weekday: 1, hour: 20, minute: 0, title: "Piano demain", body: "À 17:30" },
    ]);
  });

  it("keeps the old single reminder (10 min before) for tasks saved before", () => {
    expect(weeklyReminders([{ ...t, reminder: true }]).map((r) => r.identifier)).toEqual(["rem:p:m10"]);
  });
});

describe("nextBirthdayOccurrence / daysUntilBirthday", () => {
  const from = new Date(2026, 2, 10); // 10 mars 2026

  it("uses this year's occurrence when the birthday hasn't happened yet", () => {
    const next = nextBirthdayOccurrence("2016-04-12", from);
    expect(next.getFullYear()).toBe(2026);
    expect(next.getMonth()).toBe(3);
    expect(next.getDate()).toBe(12);
    expect(daysUntilBirthday("2016-04-12", from)).toBe(33);
  });

  it("rolls over to next year when this year's date has passed", () => {
    const next = nextBirthdayOccurrence("2016-01-05", from);
    expect(next.getFullYear()).toBe(2027);
    expect(next.getMonth()).toBe(0);
    expect(next.getDate()).toBe(5);
  });

  it("returns 0 for a birthday that is today", () => {
    expect(daysUntilBirthday("2016-03-10", from)).toBe(0);
  });
});

describe("appointments", () => {
  const base = { category: "Santé", date: "", duration: 30, priority: "medium", deadlineWeekday: null, recurring: false, reminder: false, flexible: false, synced: false, notes: "", externalProvider: null, seriesId: null, stars: 1, inDigest: true } as const;
  const rdv: Task = { ...base, memberIds: [], id: "r1", title: "Dentiste", weekday: 3, time: "14:30", appointmentDate: "2026-12-03", location: "Cabinet Dupont", remind: "eve" };
  const weekly: Task = { ...base, memberIds: [], id: "w1", title: "Piscine", weekday: 3, time: "18:00", appointmentDate: null, location: "", remind: null };
  const now = new Date(2026, 10, 18, 15, 0);

  it("keeps appointments out of the weekly recaps", () => {
    expect(digestTasks([rdv, weekly], 3).map((t) => t.id)).toEqual(["w1"]);
  });

  it("plans the reminder and the morning recap of the day", () => {
    const planned = appointmentNotifications([rdv, weekly], [], { enabled: true, time: "09:00" }, now);
    expect(planned).toEqual([
      { identifier: "rdv:r1:eve", date: new Date(2026, 11, 2, 20, 0), reminder: true, title: "Dentiste demain", body: "À 14:30 · Cabinet Dupont" },
      { identifier: "rdvday:2026-12-03", date: new Date(2026, 11, 3, 9, 0), title: "Rendez-vous aujourd'hui", body: "14:30 Dentiste · Cabinet Dupont" },
    ]);
  });

  it("recalls a stay already started only next to another appointment of the day", () => {
    // Du 2 au 4 déc. : un résumé le 2, une ligne en plus le 3, rien le 4.
    const stay = { ...rdv, id: "r2", title: "Séminaire", weekday: 2 as const, time: "09:00", appointmentDate: "2026-12-02", duration: 2 * 1440 + 540, location: "", remind: null };
    const planned = appointmentNotifications([{ ...rdv, remind: null }, stay], [], { enabled: true, time: "09:00" }, now);
    expect(planned.map((n) => [n.identifier, n.body])).toEqual([
      ["rdvday:2026-12-02", "09:00 Séminaire (jour 1/3)"],
      ["rdvday:2026-12-03", "Séminaire (jour 2/3)\n14:30 Dentiste · Cabinet Dupont"],
    ]);
  });

  it("names events, without an hour when they last all day", () => {
    const party = { ...rdv, id: "e1", title: "Fête", time: "00:00", duration: 1440, isEvent: true, allDay: true, location: "", remind: null };
    const recap = (tasks: Task[]) => appointmentNotifications(tasks, [], { enabled: true, time: "09:00" }, now).map((n) => [n.title, n.body]);
    expect(recap([party])).toEqual([["Événement aujourd'hui", "Fête"]]);
    expect(recap([party, { ...rdv, remind: null }])).toEqual([["Aujourd'hui : 2 choses prévues", "Fête\n14:30 Dentiste · Cabinet Dupont"]]);
  });

  it("plans several reminders, and none when the phone's switch is off", () => {
    const two = { ...rdv, reminders: ["m60", "morning"] };
    expect(appointmentNotifications([two], [], { enabled: false, time: "09:00" }, now).map((n) => [n.identifier, n.date])).toEqual([
      ["rdv:r1:morning", new Date(2026, 11, 3, 8, 0)],
      ["rdv:r1:m60", new Date(2026, 11, 3, 13, 30)],
    ]);
    expect(appointmentNotifications([two], [], { enabled: false, time: "09:00" }, now, false)).toEqual([]);
  });

  it("skips past appointments and the morning recap when it is off", () => {
    expect(appointmentNotifications([{ ...rdv, appointmentDate: "2026-11-10" }], [], { enabled: true, time: "09:00" }, now)).toEqual([]);
    expect(appointmentNotifications([{ ...rdv, remind: null }], [], { enabled: false, time: "09:00" }, now)).toEqual([]);
  });
});

describe("pocketMoneyMoments", () => {
  it("weekly and monthly, at 9:00", () => {
    expect(pocketMoneyMoments({ frequency: "weekly", day: 5, nextDay: "2026-11-21" }, 2)).toEqual([new Date(2026, 10, 21, 9), new Date(2026, 10, 28, 9)]);
    expect(pocketMoneyMoments({ frequency: "monthly", day: 1, nextDay: "2026-12-01" }, 2)).toEqual([new Date(2026, 11, 1, 9), new Date(2027, 0, 1, 9)]);
    expect(pocketMoneyMoments(null)).toEqual([]);
  });
});

describe("advance birthday reminder", () => {
  it("is N days before the next birthday, at 9 h, unless already past", () => {
    const from = new Date(2026, 10, 27, 10, 0);
    expect(advanceReminderDate("2000-12-10T12:00:00", 7, from)).toEqual(new Date(2026, 11, 3, 9, 0));
    expect(advanceReminderDate("2000-11-30T12:00:00", 7, from)).toBeNull();
    expect(advanceReminderDate("2000-12-10T12:00:00", 0, from)).toBeNull();
    expect(advanceReminderText({ id: "a", name: "Mamie", birthday: "", giftsLeft: 2 }, 7)).toBe("Dans 7 jours : l'anniversaire de Mamie. Tu as 2 idées de cadeau.");
    expect(advanceReminderText({ id: "a", name: "Inès", birthday: "" }, 1)).toBe("Demain : l'anniversaire d'Inès. Pense au cadeau !");
  });
});
