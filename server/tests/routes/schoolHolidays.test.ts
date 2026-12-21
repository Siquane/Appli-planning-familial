import request from "supertest";
import { afterEach, describe, expect, it } from "vitest";
import { app } from "../../src/index";
import { holidaysBetween, parseRecords, setSchoolHolidaysFetch } from "../../src/lib/schoolHolidays";
import { authHeader, signup } from "../helpers";

// Lignes au format du jeu officiel (une par académie, avec doublons).
const RECORDS = [
  { description: "Vacances de Noël", start_date: "2026-12-18T23:00:00+00:00", end_date: "2027-01-03T23:00:00+00:00", zones: "Zone C", population: "-" },
  { description: "Vacances de Noël", start_date: "2026-12-18T23:00:00+00:00", end_date: "2027-01-03T23:00:00+00:00", zones: "Zone C", population: "Élèves" },
  { description: "Vacances de Noël", start_date: "2026-12-18T23:00:00+00:00", end_date: "2027-01-03T23:00:00+00:00", zones: "Zone A", population: "-" },
  { description: "Vacances d'Été", start_date: "2027-07-02T22:00:00+00:00", end_date: "2027-08-31T22:00:00+00:00", zones: "Zone B", population: "-" },
  { description: "Vacances d'Été", start_date: "2027-07-02T22:00:00+00:00", end_date: "2027-08-30T22:00:00+00:00", zones: "Zone B", population: "Enseignants" },
  { description: "Vacances de Noël", start_date: "2026-12-18T23:00:00+00:00", end_date: "2027-01-03T23:00:00+00:00", zones: "Guadeloupe", population: "-" },
];

describe("Vacances scolaires", () => {
  afterEach(() => setSchoolHolidaysFetch(async () => ({ ok: false, json: async () => ({}) })));

  it("turns official rows into one period per zone, last day off included", () => {
    const h = parseRecords(RECORDS);
    expect(h).toEqual([
      { name: "Vacances de Noël", zone: "A", start: "2026-12-19", end: "2027-01-03" },
      { name: "Vacances de Noël", zone: "C", start: "2026-12-19", end: "2027-01-03" },
      { name: "Vacances d'été", zone: "B", start: "2027-07-03", end: "2027-08-31" },
    ]);
    expect(holidaysBetween(h, "C", "2027-01-03", "2027-02-01")).toHaveLength(1);
    expect(holidaysBetween(h, "C", "2027-01-04", "2027-02-01")).toHaveLength(0);
  });

  it("asks for the zone, then gives the holidays of that zone", async () => {
    let calls = 0;
    setSchoolHolidaysFetch(async () => {
      calls++;
      return { ok: true, json: async () => ({ results: RECORDS }) };
    });
    const { accessToken } = await signup(app);
    const h = authHeader(accessToken);

    const first = await request(app).get("/school-holidays").set(h);
    expect(first.body).toEqual({ zone: null, holidays: [] });

    expect((await request(app).put("/school-holidays/zone").set(h).send({ zone: "D" })).status).toBe(400);
    expect((await request(app).put("/school-holidays/zone").set(h).send({ zone: "C" })).body).toEqual({ zone: "C" });

    const res = await request(app).get("/school-holidays?from=2026-12-01&to=2027-12-31").set(h);
    expect(res.body).toEqual({ zone: "C", holidays: [{ name: "Vacances de Noël", start: "2026-12-19", end: "2027-01-03" }] });
    await request(app).get("/school-holidays?from=2026-12-01&to=2027-12-31").set(h);
    expect(calls).toBe(1);

    await request(app).put("/school-holidays/zone").set(h).send({ zone: "none" });
    expect((await request(app).get("/school-holidays").set(h)).body).toEqual({ zone: "none", holidays: [] });
  });
});
