import { repliesFor, toggleEmoji, type PrideReply } from "../prideReply";

const reply = (over: Partial<PrideReply>): PrideReply => ({ id: "1", day: "2026-12-21", name: "Anaïs", emoji: "👏", text: "", mine: true, seen: false, ...over });

describe("réponses aux fiertés", () => {
  it("choisit, change et retire un émoji sans toucher au petit mot", () => {
    expect(toggleEmoji({ emoji: "", text: "Bravo" }, "👏")).toEqual({ emoji: "👏", text: "Bravo" });
    expect(toggleEmoji({ emoji: "👏", text: "Bravo" }, "💛")).toEqual({ emoji: "💛", text: "Bravo" });
    expect(toggleEmoji({ emoji: "👏", text: "Bravo" }, "👏")).toEqual({ emoji: "", text: "Bravo" });
  });

  it("sépare ma réponse de celle de l'autre parent, jour par jour", () => {
    const list = [reply({}), reply({ id: "2", name: "Paul", mine: false }), reply({ id: "3", day: "2026-12-22" })];
    expect(repliesFor(list, "2026-12-21")).toMatchObject({ mine: { id: "1" }, others: [{ id: "2" }] });
    expect(repliesFor(list, "2026-12-23")).toEqual({ mine: null, others: [] });
    expect(repliesFor(undefined, "2026-12-21")).toEqual({ mine: null, others: [] });
  });
});
