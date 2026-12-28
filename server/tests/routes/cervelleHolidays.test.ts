import request from "supertest";
import { afterEach, describe, expect, it } from "vitest";
import { app } from "../../src/index";
import { prisma } from "../../src/db";
import { addDays, parisDay } from "../../src/lib/cervelle/days";
import { HOLIDAY_OUTFITS } from "../../src/lib/cervelle/holidays";
import { setPushSender, type PushMessage } from "../../src/lib/familyAlerts";
import { HOLIDAY_PUSH, notifyHolidays } from "../../src/routes/cervelleHolidays";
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

  it("lets the child take the holiday outfit off and put it back, for these holidays only", async () => {
    const { accessToken } = await signup(app);
    const auth = authHeader(accessToken);
    const learnerId = (await request(app).post("/cervelle/learners").set(auth).send({ name: "Jules", level: "primaire" })).body.learner.id as string;
    const code = await request(app).post(`/cervelle/learners/${learnerId}/code`).set(auth);
    const child = { Authorization: `Bearer ${(await request(app).post("/cervelle/child/login").send({ code: code.body.code })).body.token}` };
    const current = async () => (await request(app).get("/cervelle/learners/me/home").set(child)).body.learner.holiday.current;
    const outfit = (on: unknown) => request(app).put("/cervelle/learners/me/holidays/outfit").set(child).send({ on });
    await prisma.learner.update({ where: { id: learnerId }, data: { equipped: ["beret"] } });
    expect((await outfit(false)).status).toBe(409);

    const today = parisDay();
    await prisma.learnerHoliday.create({ data: { learnerId, start: today, end: addDays(today, 3), name: "Voyage d'été" } });
    expect(await current()).toMatchObject({ outfitOn: true, wear: HOLIDAY_OUTFITS.ete });
    expect((await outfit("non")).status).toBe(400);
    expect((await outfit(false)).body).toEqual({ on: false });
    expect(await current()).toMatchObject({ outfitOn: false, wear: ["beret"], outfit: HOLIDAY_OUTFITS.ete });
    expect((await outfit(true)).body).toEqual({ on: true });
    expect(await current()).toMatchObject({ outfitOn: true, wear: HOLIDAY_OUTFITS.ete });

    // Enlevée pendant d'autres vacances : elle est revenue pour celles-ci.
    await prisma.learner.update({ where: { id: learnerId }, data: { holidayOutfitOff: addDays(today, -60) } });
    expect(await current()).toMatchObject({ outfitOn: true });
  });

  describe("« C'est les vacances ! »", () => {
    afterEach(() => setPushSender(null));

    it("sends it once per holiday, from 10 h, during the first days only", async () => {
      const sent: PushMessage[] = [];
      setPushSender(async (m) => {
        sent.push(...m);
      });
      const { accessToken } = await signup(app);
      const auth = authHeader(accessToken);
      const learnerId = (await request(app).post("/cervelle/learners").set(auth).send({ name: "Edouard", level: "primaire" })).body.learner.id as string;
      const code = await request(app).post(`/cervelle/learners/${learnerId}/code`).set(auth);
      const login = await request(app).post("/cervelle/child/login").send({ code: code.body.code });
      await request(app).put("/cervelle/child/push").set({ Authorization: `Bearer ${login.body.token}` }).send({ token: "ExponentPushToken[vac]" });

      const today = parisDay();
      const at = (h: number) => new Date(`${today}T${String(h - 1).padStart(2, "0")}:30:00Z`);
      await request(app).post(`/cervelle/learners/${learnerId}/holidays`).set(auth).send({ start: addDays(today, -2), end: addDays(today, 5) });

      await notifyHolidays(at(8));
      expect(sent.filter((m) => m.to === "ExponentPushToken[vac]")).toHaveLength(0);
      await notifyHolidays(at(14));
      await notifyHolidays(at(15));
      expect(sent.filter((m) => m.to === "ExponentPushToken[vac]")).toEqual([expect.objectContaining(HOLIDAY_PUSH)]);
    });

    it("stays quiet when the holidays began more than 3 days ago", async () => {
      const sent: PushMessage[] = [];
      setPushSender(async (m) => {
        sent.push(...m);
      });
      const { accessToken } = await signup(app);
      const auth = authHeader(accessToken);
      const learnerId = (await request(app).post("/cervelle/learners").set(auth).send({ name: "Jules", level: "primaire" })).body.learner.id as string;
      await prisma.learnerDevice.create({ data: { learnerId, tokenHash: `h-${learnerId}`, pushToken: "ExponentPushToken[old]" } });
      const today = parisDay();
      await prisma.learnerHoliday.create({ data: { learnerId, start: addDays(today, -5), end: addDays(today, 5) } });
      await notifyHolidays(new Date(`${today}T13:00:00Z`));
      expect(sent.filter((m) => m.to === "ExponentPushToken[old]")).toHaveLength(0);
    });
  });
});
