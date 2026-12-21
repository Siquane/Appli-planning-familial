import request from "supertest";
import { describe, expect, it } from "vitest";
import { app } from "../../src/index";
import { prisma } from "../../src/db";
import { addDays, parisDay } from "../../src/lib/cervelle/days";
import { HOLIDAY_OUTFITS } from "../../src/lib/cervelle/holidays";
import { authHeader, signup } from "../helpers";

describe("Cervelle — mode vacances", () => {
  it("lets a parent add holiday days: the streak is safe, Cervelle dresses up, challenges are small", async () => {
    const { accessToken } = await signup(app);
    const auth = authHeader(accessToken);
    const learnerId = (await request(app).post("/cervelle/learners").set(auth).send({ name: "Jules", level: "primaire" })).body.learner.id as string;
    const url = `/cervelle/learners/${learnerId}`;
    const today = parisDay();
    // Dernière révision il y a 5 jours, sans gel : sans vacances, la série serait cassée.
    await prisma.learner.update({ where: { id: learnerId }, data: { streak: 9, lastStudyDay: addDays(today, -5), streakFreezes: 0, equipped: ["beret"] } });
    expect((await request(app).get(`${url}/home`).set(auth)).body.learner.streak).toBe(0);

    expect((await request(app).post(`${url}/holidays`).set(auth).send({ start: today, end: addDays(today, -1) })).status).toBe(400);
    const added = await request(app).post(`${url}/holidays`).set(auth).send({ start: addDays(today, -4), end: addDays(today, 3), name: "Voyage d'été" });
    expect(added.status).toBe(201);

    const home = await request(app).get(`${url}/home`).set(auth);
    expect(home.body.learner.streak).toBe(9);
    expect(home.body.learner.holiday.current).toMatchObject({ name: "Voyage d'été", kind: "ete", daysLeft: 3, wear: HOLIDAY_OUTFITS.ete });
    expect(home.body.learner.equipped).toEqual(["beret"]);
    expect(home.body.missions).toMatchObject({ holiday: true });
    expect(home.body.missions.list.map((m: { id: string }) => m.id)).toEqual(["minuteur", "journal"]);

    // Une séance pendant les vacances fait grandir la série, sans gel.
    const done = await request(app).post(`${url}/focus`).set(auth).send({ seconds: 6 * 60 });
    expect(done.body.learner.streak).toBe(10);
    expect(done.body.freeze).toEqual({ used: 0, earned: false });

    const reminders = await request(app).get(`${url}/reminders`).set(auth);
    expect(reminders.body.holidays).toEqual([{ name: "Voyage d'été", start: addDays(today, -4), end: addDays(today, 3) }]);

    const settings = await request(app).get(`${url}/holidays`).set(auth);
    expect(settings.body).toMatchObject({ zone: null, auto: true, extra: [{ id: added.body.holiday.id, start: addDays(today, -4) }] });
    expect((await request(app).put(`${url}/holidays/auto`).set(auth).send({ auto: false })).body).toEqual({ auto: false });
    expect((await request(app).delete(`${url}/holidays/${added.body.holiday.id}`).set(auth)).status).toBe(204);
    expect((await request(app).get(`${url}/home`).set(auth)).body.learner.holiday.current).toBeNull();
  });
});
