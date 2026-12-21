import { describe, expect, it } from "vitest";
import { currentStreak, freezeView, missions, studyDay, type MissionContext } from "../../src/lib/cervelle/game";
import { dressForHoliday, holidayKind, holidayState, HOLIDAY_OUTFITS, mergePeriods, shelteredDays } from "../../src/lib/cervelle/holidays";
import { shopItem } from "../../src/lib/cervelle/shop";

const noel = { name: "Vacances de Noël", start: "2026-12-19", end: "2027-01-03", source: "zone" as const };
const sheltered = shelteredDays([noel], "2026-12-01", "2027-01-10");

describe("mode vacances : la série à l'abri", () => {
  it("des jours de vacances sans révision ne cassent pas la série et n'usent pas de gel", () => {
    const s = { lastStudyDay: "2026-12-18", streak: 12, freezes: 1, sheltered };
    expect(currentStreak(s.lastStudyDay, s.streak, "2026-12-30", s.freezes, sheltered)).toBe(12);
    expect(freezeView(s, "2026-12-30")).toMatchObject({ count: 1, guarding: 0 });
    // Rentrée le lundi 4 : la série continue et grandit.
    expect(studyDay(s, "2027-01-04")).toMatchObject({ streak: 13, freezes: 1, used: 0 });
  });

  it("un jour travaillé pendant les vacances fait grandir la série", () => {
    expect(studyDay({ lastStudyDay: "2026-12-18", streak: 12, freezes: 0, sheltered }, "2026-12-24")).toMatchObject({ streak: 13, used: 0 });
  });

  it("sans vacances, les gels jouent leur rôle habituel", () => {
    expect(currentStreak("2026-12-10", 5, "2026-12-14", 1)).toBe(0);
    expect(studyDay({ lastStudyDay: "2026-12-10", streak: 5, freezes: 1 }, "2026-12-12")).toMatchObject({ streak: 6, used: 1 });
  });

  it("un jour d'école raté juste après les vacances use un gel", () => {
    expect(studyDay({ lastStudyDay: "2026-12-18", streak: 4, freezes: 1, sheltered }, "2027-01-05")).toMatchObject({ streak: 5, freezes: 0, used: 1, frozenDays: ["2027-01-04"] });
  });
});

describe("mode vacances : les périodes", () => {
  it("reconnaît le type de vacances d'après son nom", () => {
    expect(holidayKind("Vacances de la Toussaint")).toBe("toussaint");
    expect(holidayKind("Vacances de Noël")).toBe("noel");
    expect(holidayKind("Vacances d'hiver")).toBe("hiver");
    expect(holidayKind("Vacances de printemps")).toBe("printemps");
    expect(holidayKind("Vacances d'été")).toBe("ete");
    expect(holidayKind("Pont de l'Ascension")).toBe("pont");
    expect(holidayKind("Voyage chez mamie")).toBe("autre");
  });

  it("chaque tenue de vacances existe dans la boutique, un objet par emplacement", () => {
    for (const outfit of Object.values(HOLIDAY_OUTFITS)) {
      const slots = outfit.map((id) => shopItem(id)?.slot);
      expect(slots.every(Boolean)).toBe(true);
      expect(new Set(slots).size).toBe(slots.length);
    }
  });

  it("la tenue de vacances prend la place des emplacements qu'elle occupe", () => {
    const slotOf = (id: string) => shopItem(id)?.slot;
    expect(dressForHoliday(["beret", "bleu", "livre"], HOLIDAY_OUTFITS.ete, slotOf)).toEqual(["bleu", ...HOLIDAY_OUTFITS.ete]);
  });

  it("vacances en cours, bientôt, puis carte postale au retour", () => {
    const extra = { name: "Vacances", start: "2027-01-04", end: "2027-01-05", source: "parent" as const };
    expect(mergePeriods([extra, noel])).toEqual([{ ...noel, end: "2027-01-05" }]);
    expect(holidayState([noel], "2026-12-17").soon).toMatchObject({ name: "Vacances de Noël", inDays: 2 });
    expect(holidayState([noel], "2026-12-21").current).toMatchObject({ kind: "noel", daysLeft: 13, outfit: HOLIDAY_OUTFITS.noel });
    expect(holidayState([noel], "2027-01-05")).toMatchObject({ current: null, ended: { name: "Vacances de Noël" } });
    expect(holidayState([noel], "2027-01-10").ended).toBeNull();
  });
});

describe("mode vacances : petits défis facultatifs", () => {
  const base: MissionContext = {
    sessions: [],
    answersToday: 5,
    focusMinutes: 0,
    habitsChecked: 0,
    habitsPlanned: 0,
    todosDoneToday: 0,
    todosAddedToday: 0,
    todosOpen: 0,
    journalToday: false,
    hasRevisions: true,
    focusTarget: 20,
    holiday: true,
  };
  it("trois petits défis sur ce que l'enfant sait déjà", () => {
    const m = missions(base, "x");
    expect(m.list.map((x) => x.id)).toEqual(["rejouer", "fiche", "journal"]);
    expect(m.done).toBe(1);
  });
  it("sans leçon : le minuteur et le journal", () => {
    expect(missions({ ...base, hasRevisions: false }, "x").list.map((x) => x.id)).toEqual(["minuteur", "journal"]);
  });
});
