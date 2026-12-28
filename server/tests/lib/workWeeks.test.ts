import { describe, expect, it } from "vitest";
import { applyWorkWeeks, workMinutes } from "../../src/lib/workWeeks";
import { scoreCandidate, type Constraints, type SchedulableTask } from "../../src/lib/scheduling";

const t = (id: string, weekday: number, over = {}) => ({ id, weekday, time: "09:00", duration: 510, appointmentDate: null as string | null, holidayMode: "auto", ...over });

describe("applyWorkWeeks", () => {
  it("moves, removes and adds the linked tasks, and leaves the rest alone", () => {
    const tasks = [t("mon", 0), t("tue", 1), t("wed", 2), t("other", 0)];
    const out = applyWorkWeeks(tasks, [
      {
        taskIds: ["mon", "tue", "wed"],
        changes: [
          { day: 0, start: "08:00", end: "12:00" },
          { day: 1, start: null, end: null },
          { day: 5, start: "10:00", end: "14:30" },
        ],
      },
    ]);
    expect(out.map((x) => [x.id, x.weekday, x.time, x.duration]).sort()).toEqual([
      ["mon", 0, "08:00", 240],
      ["mon~5", 5, "10:00", 270],
      ["other", 0, "09:00", 510],
      ["wed", 2, "09:00", 510],
    ]);
    expect(tasks[0].time).toBe("09:00");
  });

  it("merges a morning and an afternoon into the new hours, and handles nights", () => {
    const out = applyWorkWeeks([t("am", 0, { duration: 180 }), t("pm", 0, { time: "14:00", duration: 180 })], [{ taskIds: ["am", "pm"], changes: [{ day: 0, start: "22:00", end: "06:00" }] }]);
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ id: "am", time: "22:00", duration: 480 });
    expect(workMinutes("23:30", "00:15")).toBe(45);
  });
});

describe("scoreCandidate with a different week", () => {
  const base: Constraints = { sleepStart: "22:00", sleepEnd: "07:00", lunchStart: "12:00", lunchEnd: "13:00", dndStart: "21:00", dndEnd: "22:00" };
  const task: SchedulableTask = { id: "x", weekday: 0, time: "09:00", priority: "medium", deadlineWeekday: null, memberIds: [], duration: 30 };
  const work = { days: [0, 1], start: "09:00", end: "17:30", changes: [{ day: 0, start: null, end: null }, { day: 5, start: "09:00", end: "12:00" }] };

  it("frees a day off and blocks an extra day, for the changed days only", () => {
    expect(scoreCandidate(0, "10:00", task, [], { ...base, work })).not.toBeNull();
    expect(scoreCandidate(1, "10:00", task, [], { ...base, work })).toBeNull();
    expect(scoreCandidate(5, "10:00", task, [], { ...base, work })).toBeNull();
    expect(scoreCandidate(5, "14:00", task, [], { ...base, work })).not.toBeNull();
  });
});
