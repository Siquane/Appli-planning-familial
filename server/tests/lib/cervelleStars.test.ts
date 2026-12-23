import { describe, expect, it } from "vitest";
import { monthRange, openChest, paidSteps, PATH_END, starsOf, STEPS, themeOf } from "../../src/lib/cervelle/stars";

const none = { quizzes: [], interros: 0, studyDays: [], chests: 0, wins: 0, badges: 0 };

describe("Cervelle — chemin d'étoiles", () => {
  it("counts stars from revising, regularity, missions, duels and badges", () => {
    const s = starsOf({ ...none, quizzes: [{ mode: "a_revoir", total: 6 }, { mode: "qcm", total: 5 }], interros: 1, studyDays: ["2026-11-02", "2026-11-02", "2026-11-03"], chests: 2, wins: 1, badges: 1 });
    // Quizzes: ½ + ½ (effort: « à revoir ») + ½ = 1,5 → 1 star; the interro: 2.
    expect(s).toEqual({ revision: 1 + 2, regularite: 2, missions: 6, defis: 3 + 2, total: 3 + 2 + 6 + 5 });
  });

  it("gives a bonus for each full week in a row", () => {
    const days = Array.from({ length: 15 }, (_, i) => `2026-11-${String(i + 1).padStart(2, "0")}`);
    expect(starsOf({ ...none, studyDays: days }).regularite).toBe(15 + 2 * 5);
    // A gap breaks the run.
    expect(starsOf({ ...none, studyDays: days.filter((d) => d !== "2026-11-04") }).regularite).toBe(14 + 5);
  });

  it("knows months and themes, and ends with the item", () => {
    expect(monthRange("2026-02")).toEqual({ from: "2026-02-01", to: "2026-02-28" });
    expect(monthRange("2026-12")).toEqual({ from: "2026-12-01", to: "2026-12-31" });
    expect(themeOf("2026-11").id).not.toBe(themeOf("2026-12").id);
    expect(STEPS).toHaveLength(100);
    expect(STEPS.at(-1)).toEqual({ at: 200, reward: { type: "item" } });
    // A reward every 5 squares (10 stars): coins and chests in turn.
    expect(STEPS.filter((s) => s.reward.type !== "none").map((s) => s.at).slice(0, 4)).toEqual([10, 20, 30, 40]);
    expect(STEPS[4].reward).toEqual({ type: "coins", coins: 10 });
    expect(STEPS[9].reward).toEqual({ type: "chest" });
  });

  it("opens chests: coins most of the time, sometimes an item still to win", () => {
    expect(openChest(() => 0.9, ["casquette"])).toEqual({ coins: 15 + 45, item: null });
    expect(openChest(() => 0.1, ["casquette"])).toEqual({ coins: 0, item: "casquette" });
    expect(openChest(() => 0.1, []).item).toBeNull();
  });

  it("carries the rewards of the old 500-star path over, so nothing is paid twice", () => {
    const ev = (key: string) => ({ key });
    const paid = paidSteps([ev("step:2026-12:25"), ev("step:2026-12:50"), ev("path:2026-12:30"), ev("step:2026-11:25")], "2026-12");
    // Old 25 and 50 take the first free rewarding squares (10 and 20); 30 was paid on the new path.
    expect([...paid.keys()].sort((a, b) => a - b)).toEqual([10, 20, 30]);
    expect(paid.get(10)!.key).toBe("step:2026-12:25");
    // The old path's item stays the item.
    expect(paidSteps([ev("step:2026-12:500")], "2026-12").get(PATH_END)!.key).toBe("step:2026-12:500");
  });
});
