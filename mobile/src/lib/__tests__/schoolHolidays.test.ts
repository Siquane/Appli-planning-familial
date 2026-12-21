import { holidayBanner, holidayNotifications } from "../schoolHolidays";

const HOLIDAYS = [
  { name: "Vacances de Noël", start: "2026-12-19", end: "2027-01-03" },
  { name: "Pont de l'Ascension", start: "2027-05-06", end: "2027-05-09" },
];

describe("holidayBanner", () => {
  it("shows the holiday and the day school starts again", () => {
    expect(holidayBanner(HOLIDAYS, "2026-12-21")).toEqual({ title: "Vacances de Noël", detail: "Rentrée lundi 4 janv.", during: true });
    expect(holidayBanner(HOLIDAYS, "2027-01-03")?.during).toBe(true);
    expect(holidayBanner(HOLIDAYS, "2027-01-04")).toBeNull();
  });

  it("flags the last school day before the holidays", () => {
    // Vendredi 18 décembre : les vacances commencent samedi.
    expect(holidayBanner(HOLIDAYS, "2026-12-18")).toEqual({ title: "Dernier jour d'école", detail: "Les vacances de Noël commencent ce soir", during: false });
    expect(holidayBanner(HOLIDAYS, "2026-12-17")).toBeNull();
    // Mercredi 5 mai, veille du pont (jeudi).
    expect(holidayBanner(HOLIDAYS, "2027-05-05")?.title).toBe("Dernier jour d'école");
  });
});

describe("holidayNotifications", () => {
  it("plans the eve of the holidays and of the return, in the future only", () => {
    const n = holidayNotifications(HOLIDAYS, new Date(2026, 11, 18, 19));
    expect(n.map((x) => x.identifier)).toEqual(["holiday:back:2027-01-04", "holiday:start:2027-05-06", "holiday:back:2027-05-10"]);
    expect(n[0].date).toEqual(new Date(2027, 0, 3, 18));
    expect(n[0].body).toBe("Pense à préparer les cartables pour lundi 4 janv.");
    expect(holidayNotifications(HOLIDAYS, new Date(2026, 11, 1))[0]).toMatchObject({ title: "Vacances demain", body: "Les vacances de Noël commencent demain. Profites-en bien !" });
  });
});
