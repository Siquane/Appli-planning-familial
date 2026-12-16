import { describe, expect, it } from "vitest";
import { currentStreak, freezeView, FREEZE_MAX, studyDay } from "../../src/lib/cervelle/game";

describe("gels de série", () => {
  it("un jour raté avec un gel : la série continue, le gel est utilisé", () => {
    const r = studyDay({ lastStudyDay: "2026-12-10", streak: 4, freezes: 1 }, "2026-12-12");
    expect(r).toMatchObject({ streak: 5, freezes: 0, used: 1, frozenDays: ["2026-12-11"] });
  });

  it("deux jours ratés avec deux gels : la série continue", () => {
    const r = studyDay({ lastStudyDay: "2026-12-10", streak: 4, freezes: 2 }, "2026-12-13");
    expect(r).toMatchObject({ streak: 5, freezes: 0, used: 2, frozenDays: ["2026-12-11", "2026-12-12"] });
  });

  it("plus de jours ratés que de gels : la série repart, les gels restent", () => {
    const r = studyDay({ lastStudyDay: "2026-12-10", streak: 4, freezes: 1 }, "2026-12-13");
    expect(r).toMatchObject({ streak: 1, freezes: 1, used: 0 });
  });

  it("sans jour raté, aucun gel n'est utilisé", () => {
    expect(studyDay({ lastStudyDay: "2026-12-11", streak: 2, freezes: 1 }, "2026-12-12")).toMatchObject({ streak: 3, freezes: 1, used: 0 });
    expect(studyDay({ lastStudyDay: "2026-12-12", streak: 3, freezes: 1 }, "2026-12-12")).toMatchObject({ streak: 3, freezes: 1, used: 0 });
  });

  it("un gel gagné tous les 7 jours de révision, 2 au plus", () => {
    expect(studyDay({ lastStudyDay: "2026-12-11", streak: 6, freezes: 0 }, "2026-12-12")).toMatchObject({ streak: 7, freezes: 1, earned: true });
    expect(studyDay({ lastStudyDay: "2026-12-11", streak: 13, freezes: 1 }, "2026-12-12")).toMatchObject({ streak: 14, freezes: 2, earned: true });
    expect(studyDay({ lastStudyDay: "2026-12-11", streak: 20, freezes: FREEZE_MAX }, "2026-12-12")).toMatchObject({ streak: 21, freezes: 2, earned: false });
  });

  it("la série affichée tient compte des gels", () => {
    expect(currentStreak("2026-12-10", 4, "2026-12-12", 0)).toBe(0);
    expect(currentStreak("2026-12-10", 4, "2026-12-12", 1)).toBe(4);
    expect(currentStreak("2026-12-10", 4, "2026-12-13", 1)).toBe(0);
  });

  it("ce que voit l'enfant : le gel qui protège la série est déjà compté", () => {
    const v = freezeView({ lastStudyDay: "2026-12-10", streak: 4, freezes: 2, frozenDays: ["2026-12-01"] }, "2026-12-12");
    expect(v).toEqual({ count: 1, max: 2, nextIn: 3, guarding: 1, days: ["2026-12-01", "2026-12-11"] });
    expect(freezeView({ lastStudyDay: "2026-12-12", streak: 7, freezes: 2 }, "2026-12-12")).toMatchObject({ count: 2, nextIn: null, guarding: 0 });
    expect(freezeView({ lastStudyDay: "2026-12-05", streak: 4, freezes: 1 }, "2026-12-12")).toMatchObject({ count: 1, nextIn: 7, guarding: 0, days: [] });
  });
});
