import { describe, expect, it } from "vitest";
import { chestCandidates, cleanOutfit, equip, levelNeeded, giftNow, giftOf, GIFTS, onSale, owns, worn, readOutfits, SERIES, SHOP, shopItem, SLOTS } from "../../src/lib/cervelle/shop";

const item = (id: string) => shopItem(id)!;

describe("Cervelle — boutique", () => {
  it("puts items in known series of at least 5, all for sale", () => {
    const ids = SERIES.map((s) => s.id);
    for (const i of SHOP.filter((x) => x.series)) {
      expect(ids).toContain(i.series);
      expect(i.kind).toBe("normal");
    }
    for (const s of ids) expect(SHOP.filter((i) => i.series === s).length).toBeGreaterThanOrEqual(5);
    expect(item("bandeau").series).toBe("sport");
  });

  it("has unique ids, known slots, and every slot filled", () => {
    expect(new Set(SHOP.map((i) => i.id)).size).toBe(SHOP.length);
    for (const slot of SLOTS) expect(SHOP.some((i) => i.slot === slot)).toBe(true);
    expect(SHOP.filter((i) => i.kind === "badge").every((i) => i.price === 0 && i.badge)).toBe(true);
  });

  it("sells seasonal items only in their season, even over New Year", () => {
    expect(onSale(item("bonnet_noel"), "2026-12-15")).toBe(true);
    expect(onSale(item("bonnet_noel"), "2027-01-04")).toBe(true);
    expect(onSale(item("bonnet_noel"), "2026-11-17")).toBe(false);
    expect(onSale(item("citrouille"), "2026-10-31")).toBe(true);
    expect(onSale(item("casquette"), "2026-07-01")).toBe(true);
    expect(onSale(item("couronne_or"), "2026-07-01")).toBe(false);
  });

  it("unlocks badge items with the badge, any year for a holiday", () => {
    expect(owns(item("couronne_or"), [], ["regulier:2"])).toBe(false);
    expect(owns(item("couronne_or"), [], ["regulier:3"])).toBe(true);
    expect(owns(item("guirlande"), [], ["fete:noel:2026"])).toBe(true);
    expect(owns(item("rose"), [], [])).toBe(true);
  });

  it("keeps one item per slot; pink just clears the colour", () => {
    expect(equip(["casquette", "lunettes"], "toque")).toEqual(["lunettes", "toque"]);
    expect(equip(["bleu", "lunettes"], "rose")).toEqual(["lunettes"]);
    expect(cleanOutfit(["casquette", "toque", "inconnu", "bleu"], ["casquette", "toque"], [])).toEqual(["toque"]);
  });

  it("reads saved outfits safely", () => {
    expect(readOutfits(null)).toEqual([null, null, null]);
    expect(readOutfits([["casquette", 3], null, "x", ["y"]])).toEqual([["casquette"], null, null]);
  });

  it("lends the « cadeau du jour » for its 24 hours only, then takes it off unless bought", () => {
    const gifts = [{ item: "aurore", from: "2026-12-13T07:00:00Z", to: "2026-12-14T07:00:00Z" }];
    const before = new Date("2026-12-13T06:59:00Z");
    const during = new Date("2026-12-13T15:00:00Z");
    const after = new Date("2026-12-14T07:00:00Z");
    expect(giftOf("aurore", during, gifts)).not.toBeNull();
    expect(giftOf("aurore", before, gifts)).toBeNull();
    expect(giftOf("aurore", after, gifts)).toBeNull();
    expect(giftNow(during, gifts)?.item).toBe("aurore");
    expect(owns(item("aurore"), [], [], during, gifts)).toBe(true);
    expect(owns(item("aurore"), [], [], after, gifts)).toBe(false);
    // Without a date (buying), the gift doesn't count: it can be bought to keep it.
    expect(owns(item("aurore"), [], [])).toBe(false);
    expect(worn(["aurore", "casquette"], ["casquette"], during, gifts)).toEqual(["aurore", "casquette"]);
    expect(worn(["aurore", "casquette"], ["casquette"], after, gifts)).toEqual(["casquette"]);
    expect(worn(["aurore"], ["aurore"], after, gifts)).toEqual(["aurore"]);
    expect(cleanOutfit(["aurore"], [], [], after)).toEqual([]);
  });

  it("only offers items of the shop, for 24 hours at most", () => {
    for (const g of GIFTS) {
      expect(shopItem(g.item)).not.toBeNull();
      const hours = (Date.parse(g.to) - Date.parse(g.from)) / 3_600_000;
      expect(hours).toBeGreaterThan(0);
      expect(hours).toBeLessThanOrEqual(24);
    }
  });

  it("asks for more work for the bigger items: a level of Cervelle", () => {
    expect(levelNeeded(item("casquette"))).toBe(1);
    expect(levelNeeded(item("rose"))).toBe(1);
    expect(levelNeeded(item("sorcier"))).toBe(3);
    expect(levelNeeded(item("plage"))).toBe(5);
    expect(levelNeeded(item("aurore"))).toBe(8);
    // Won items need no level: the work already earned them.
    expect(levelNeeded(item("couronne_or"))).toBe(1);
    expect(levelNeeded(item("nez_renne"))).toBe(1);
    // Every slot keeps something to buy from the very start.
    for (const slot of SLOTS.filter((s) => s !== "decor" && s !== "tenue")) {
      expect(SHOP.some((i) => i.slot === slot && i.kind === "normal" && i.price > 0 && levelNeeded(i) === 1)).toBe(true);
    }
  });

  it("never gives in a chest an item the child's level doesn't open yet", () => {
    const low = chestCandidates([], "2026-07-01", 1, 180);
    expect(low).toContain("casquette");
    expect(low).not.toContain("cape");
    expect(chestCandidates([], "2026-07-01", 3, 180)).toContain("cape");
    expect(chestCandidates(["casquette"], "2026-07-01", 1, 180)).not.toContain("casquette");
  });
});
