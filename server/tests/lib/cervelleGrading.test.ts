import { describe, expect, it } from "vitest";
import { localGrade, sameOrder } from "../../src/lib/cervelle/grading";
import { computeBadges } from "../../src/lib/cervelle/badges";
import { cleanDays, cleanQuestion } from "../../src/services/cervelleAi";

describe("grading, fine cases", () => {
  it("removes an article only when it is a word", () => {
    expect(localGrade("lecture", ["cture"])).toBeNull();
    expect(localGrade("lecture", ["la lecture"])).toBe(true);
    expect(localGrade("de l'eau", ["eau"])).toBe(true);
    expect(localGrade("la", ["la"])).toBe(true);
    expect(localGrade("le blé", ["blé"])).toBe(true);
  });

  it("never takes another number for a typo", () => {
    expect(localGrade("5", ["-5"])).toBeNull();
    expect(localGrade("−5", ["-5"])).toBe(true);
    expect(localGrade("14 juillet 1799", ["14 juillet 1789"])).toBeNull();
    expect(localGrade("1914 1918", ["1914-1918"])).toBe(true);
    expect(localGrade("10", ["10²"])).toBeNull();
    expect(localGrade("a + b", ["a × b"])).toBeNull();
    expect(localGrade("+", ["+"])).toBe(true);
  });

  it("leaves homophones and opposites to Claude", () => {
    expect(localGrade("a", ["à"])).toBeNull();
    expect(localGrade("à", ["à"])).toBe(true);
    expect(localGrade("hypotension", ["hypertension"])).toBeNull();
  });

  it("compares the order of signs and negative numbers", () => {
    expect(sameOrder(["-5", "5"], ["5", "-5"])).toBe(false);
    expect(sameOrder(["+", "-"], ["-", "+"])).toBe(false);
    expect(sameOrder(["-5", "5"], ["-5", "5"])).toBe(true);
  });
});

describe("cleaning what Claude wrote", () => {
  const qcm = (choix: string[], reponse: string) => cleanQuestion({ type: "qcm", enonce: "Q ?", choix, reponse, reponses_acceptees: [], elements: [], explication: "" });

  it("keeps pointing at the right choice when an empty one is dropped", () => {
    expect(qcm(["", "Mars", "Jupiter"], "1")).toMatchObject({ choices: ["Mars", "Jupiter"], answer: "0" });
    expect(qcm(["Mars", "", "Jupiter"], "1")).toBeNull();
    expect(qcm(["Mars", "Mars", "Jupiter"], "0")).toBeNull();
  });

  it("reads « 8h30 » and « 8h »", () => {
    expect(cleanDays([{ jour: 0, debut: "8h", fin: "9h30" }], "primaire")).toEqual([{ weekday: 0, start: "08:00", end: "09:30", title: "École", room: "" }]);
  });

  it("keeps one line per school day, from the first lesson to the last", () => {
    const lessons = [
      { jour: 1, debut: "8h", fin: "13h30" },
      { jour: 0, debut: "13h30", fin: "16h30" },
      { jour: 0, debut: "8h", fin: "12h" },
    ];
    expect(cleanDays(lessons, "college").map((d) => [d.weekday, d.start, d.end, d.title])).toEqual([
      [0, "08:00", "16:30", "Collège"],
      [1, "08:00", "13:30", "Collège"],
    ]);
  });
});

it("keeps a badge tier already won when the number goes down", () => {
  const zero = { revisions: 0, subjects: 0, reviews: 0, mastered: 0, retakes: 0, bestStreak: 0, focusSessions: 0, preparedExams: 0, answers: 0, minutes: 0 };
  const id = computeBadges(zero, [], "2026-12-28").successes[0].id;
  const s = computeBadges(zero, [], "2026-12-28", [`${id}:1`, `${id}:2`]).successes[0];
  expect(s).toMatchObject({ tier: 2, value: 0 });
});
