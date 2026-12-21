import { groupByWeek } from "../expenseWeeks";

describe("groupByWeek", () => {
  const e = (id: string, date: string) => ({ id, date });

  it("range les dépenses par semaine, de la plus récente à la plus ancienne", () => {
    const groups = groupByWeek([e("a", "2026-12-03"), e("b", "2026-12-21"), e("c", "2026-12-19"), e("d", "2026-12-14")], "2026-12-23");
    expect(groups.map((g) => g.title)).toEqual(["Cette semaine", "Semaine du 14 déc.", "Semaine du 30 nov."]);
    expect(groups.map((g) => g.items.map((i) => i.id))).toEqual([["b"], ["c", "d"], ["a"]]);
  });

  it("accepte une date complète et compte le dimanche dans la semaine qui finit", () => {
    const groups = groupByWeek([e("a", "2026-12-20T10:00:00.000Z")], "2026-12-20");
    expect(groups[0].title).toBe("Cette semaine");
  });

  it("ne renvoie rien sans dépense", () => {
    expect(groupByWeek([], "2026-12-20")).toEqual([]);
  });
});
