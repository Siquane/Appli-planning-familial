import { filterByCategories, filterByMembers, filterRecurring, hidingFilters, isCheckable, toggleMember } from "../planningFilter";

const t = (id: string, memberIds: string[]) => ({ id, memberIds });
const tasks = [t("jules", ["j"]), t("lea", ["l"]), t("both", ["j", "l"]), t("family", [])];

describe("filterByMembers", () => {
  it("keeps everything without a choice", () => {
    expect(filterByMembers(tasks, [], ["j", "l"]).map((x) => x.id)).toEqual(["jules", "lea", "both", "family"]);
  });
  it("keeps the chosen members' tasks and the family's", () => {
    expect(filterByMembers(tasks, ["j"], ["j", "l"]).map((x) => x.id)).toEqual(["jules", "both", "family"]);
  });
  it("ignores a member who no longer exists", () => {
    expect(filterByMembers(tasks, ["gone"], ["j", "l"]).map((x) => x.id)).toEqual(["jules", "lea", "both", "family"]);
  });
});

describe("toggleMember", () => {
  it("adds, removes, and goes back to everyone when all are chosen", () => {
    expect(toggleMember([], "j", ["j", "l", "e"])).toEqual(["j"]);
    expect(toggleMember(["j"], "j", ["j", "l", "e"])).toEqual([]);
    expect(toggleMember(["j", "l"], "e", ["j", "l", "e"])).toEqual([]);
  });
});

describe("filterByCategories", () => {
  const cats = [{ id: "a", category: "École" as const }, { id: "b", category: "Santé" as const }, { id: "c", category: "Maison" as const }];
  it("keeps everything without a choice or with an unknown one", () => {
    expect(filterByCategories(cats, []).length).toBe(3);
    expect(filterByCategories(cats, ["Inconnue"]).length).toBe(3);
  });
  it("keeps only the chosen categories", () => {
    expect(filterByCategories(cats, ["École", "Maison"]).map((x) => x.id)).toEqual(["a", "c"]);
  });
});

describe("isCheckable", () => {
  it("leaves School and Work out", () => {
    expect(isCheckable({ category: "École" })).toBe(false);
    expect(isCheckable({ category: "Travail" })).toBe(false);
    expect(isCheckable({ category: "Maison" })).toBe(true);
  });
});

describe("filterRecurring", () => {
  const list = [
    { id: "weekly", recurring: true },
    { id: "once", recurring: false },
  ];
  it("keeps everything when not hiding", () => {
    expect(filterRecurring(list, false).map((x) => x.id)).toEqual(["weekly", "once"]);
  });
  it("drops recurring tasks when hiding", () => {
    expect(filterRecurring(list, true).map((x) => x.id)).toEqual(["once"]);
  });
});

describe("hidingFilters", () => {
  const members = [{ id: "j", name: "Jules" }, { id: "l", name: "Léa" }];
  const none = { memberIds: [], categories: [], hideRecurring: false };
  const trip = { category: "Loisirs" as const, memberIds: ["l"], recurring: false };

  it("says which filters hide what was just saved", () => {
    expect(hidingFilters(trip, { ...none, categories: ["Travail"] }, members)).toEqual(["Travail"]);
    expect(hidingFilters(trip, { ...none, memberIds: ["j"] }, members)).toEqual(["Jules"]);
    expect(hidingFilters({ ...trip, recurring: true }, { memberIds: ["j"], categories: ["École", "Travail"], hideRecurring: true }, members)).toEqual(["École, Travail", "Jules", "sans récurrentes"]);
  });

  it("stays silent when it is visible", () => {
    expect(hidingFilters(trip, none, members)).toEqual([]);
    expect(hidingFilters(trip, { memberIds: ["l"], categories: ["Loisirs"], hideRecurring: true }, members)).toEqual([]);
    expect(hidingFilters({ ...trip, memberIds: [] }, { ...none, memberIds: ["j"] }, members)).toEqual([]);
    expect(hidingFilters(trip, { ...none, memberIds: ["gone"] }, members)).toEqual([]);
  });
});
