import request from "supertest";
import { describe, expect, it } from "vitest";
import { app } from "../../src/index";
import { prisma } from "../../src/db";
import { addDays, mondayOf, parisDay } from "../../src/lib/cervelle/days";
import { authHeader, signup } from "../helpers";

const week = mondayOf(parisDay());
const next = addDays(week, 7);

async function workTask(auth: { Authorization: string }, over = {}) {
  const res = await request(app).post("/tasks").set(auth).send({ title: "Bureau", category: "Travail", weekday: 0, time: "09:00", duration: 510, recurring: true, ...over });
  return res.body.task.id as string;
}

describe("work hours for one week", () => {
  it("saves, replaces, lists and removes a week without touching the usual hours", async () => {
    const { accessToken } = await signup(app);
    const auth = authHeader(accessToken);
    await request(app).patch("/constraints").set(auth).send({ workDays: [0, 1], workStart: "09:00", workEnd: "17:30" });
    const id = await workTask(auth);
    const school = await workTask(auth, { category: "École" });

    const saved = await request(app).put(`/constraints/weeks/${next}`).set(auth).send({ changes: [{ day: 0, start: "08:00", end: "12:00" }], taskIds: [id, school, "inconnu"] });
    expect(saved.status).toBe(200);
    expect(saved.body.week).toEqual({ week: next, changes: [{ day: 0, start: "08:00", end: "12:00" }], taskIds: [id], mine: true });

    await request(app).put(`/constraints/weeks/${next}`).set(auth).send({ changes: [{ day: 1, start: null, end: null }], taskIds: [id] });
    const list = await request(app).get("/constraints/weeks").set(auth);
    expect(list.body.weeks).toEqual([{ week: next, changes: [{ day: 1, start: null, end: null }], taskIds: [id], mine: true }]);

    expect((await request(app).get("/constraints").set(auth)).body.constraints.work).toEqual({ days: [0, 1], start: "09:00", end: "17:30" });
    expect((await request(app).get("/tasks").set(auth)).body.tasks[0].time).toBe("09:00");

    expect((await request(app).delete(`/constraints/weeks/${next}`).set(auth)).status).toBe(204);
    expect((await request(app).get("/constraints/weeks").set(auth)).body.weeks).toEqual([]);
  });

  it("refuses bad weeks and bad hours", async () => {
    const { accessToken } = await signup(app);
    const auth = authHeader(accessToken);
    const put = (w: string, changes: unknown) => request(app).put(`/constraints/weeks/${w}`).set(auth).send({ changes });
    expect((await put(addDays(week, 1), [{ day: 0, start: null, end: null }])).status).toBe(400);
    expect((await put(week, [])).status).toBe(400);
    expect((await put(week, [{ day: 0, start: "09:00", end: null }])).status).toBe(400);
    expect((await put(week, [{ day: 0, start: "09:00", end: "09:00" }])).status).toBe(400);
    expect((await put(week, [{ day: 0, start: "25:00", end: "09:00" }])).status).toBe(400);
    expect((await put(week, [{ day: 0, start: null, end: null }, { day: 0, start: null, end: null }])).status).toBe(400);
  });

  it("shows the family only the weeks that change its planning, and keeps the rest of the hours private", async () => {
    const owner = await signup(app);
    const partner = await signup(app);
    const auth = authHeader(owner.accessToken);
    const id = await workTask(auth);
    await request(app).put(`/constraints/weeks/${week}`).set(auth).send({ changes: [{ day: 0, start: "08:00", end: "12:00" }], taskIds: [id] });
    await request(app).put(`/constraints/weeks/${next}`).set(auth).send({ changes: [{ day: 0, start: null, end: null }] });
    await prisma.user.update({ where: { id: partner.user.id }, data: { familyOwnerId: owner.user.id, familyRole: "full" } });
    const seen = await request(app).get("/constraints/weeks").set(authHeader(partner.accessToken));
    expect(seen.body.weeks).toEqual([{ week, changes: [{ day: 0, start: "08:00", end: "12:00" }], taskIds: [id], mine: false }]);
    // Une autre famille ne voit rien.
    const stranger = await signup(app);
    expect((await request(app).get("/constraints/weeks").set(authHeader(stranger.accessToken))).body.weeks).toEqual([]);
  });

  it("is used by « Replanifier » this week and by the shared planning page", async () => {
    const { accessToken } = await signup(app);
    const auth = authHeader(accessToken);
    const everyDay = [0, 1, 2, 3, 4, 5, 6];
    await request(app).get("/constraints").set(auth);
    await request(app).patch("/constraints").set(auth).send({ workDays: everyDay, workStart: "00:00", workEnd: "23:59" });
    const member = (await request(app).post("/members").set(auth).send({ name: "Claire" })).body.member;
    const id = await workTask(auth, { memberIds: [member.id] });
    await request(app).post("/tasks").set(auth).send({ title: "Courses", category: "Maison", weekday: 3, time: "18:00", flexible: true });
    expect((await request(app).get("/tasks/replan/proposals").set(auth)).body.proposals).toEqual([]);

    await request(app).put(`/constraints/weeks/${week}`).set(auth).send({ changes: [{ day: 0, start: "06:15", end: "07:20" }], taskIds: [id] });
    const { proposals } = (await request(app).get("/tasks/replan/proposals").set(auth)).body;
    expect(proposals).toHaveLength(1);
    expect(new Set(proposals[0].candidates.map((c: { weekday: number }) => c.weekday))).toEqual(new Set([0]));

    const token = (await request(app).get("/share/members").set(auth)).body.links[0].token;
    const page = async (w: string) => (await request(app).get(`/share/m/${token}?week=${w}`)).text;
    expect(await page(week)).toContain("06:15");
    expect(await page(next)).not.toContain("06:15");
  });
});
