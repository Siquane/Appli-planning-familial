import request from "supertest";
import { describe, expect, it, vi } from "vitest";
import { app } from "../../src/index";
import { prisma } from "../../src/db";
import * as storage from "../../src/lib/storage";
import { parisDay } from "../../src/lib/cervelle/days";
import { childAllowed } from "../../src/lib/childAccess";
import { memberAge } from "../../src/lib/stars";
import { renderSplitPage } from "../../src/lib/splitPage";
import { authHeader, signup } from "../helpers";

// Bugs trouvés à la revue complète de décembre 2026, un test chacun.

async function account(name = "Claire Dubois") {
  const { accessToken, user } = await signup(app, { name });
  return { auth: authHeader(accessToken), id: user.id, email: user.email };
}
const member = async (auth: Record<string, string>, data: object) => (await request(app).post("/members").set(auth).send(data)).body.member as { id: string; initials: string };
const task = { title: "Danse", category: "Loisirs", weekday: 2, time: "17:00" };

describe("signing in", () => {
  it("accepts the address in another case or with a stray space, and never makes a second account of it", async () => {
    const email = `Claire.D${Date.now()}@Passerelle.test`;
    await signup(app, { email });
    const res = await request(app).post("/auth/login").send({ email: ` ${email.toLowerCase()} `, password: "password123" });
    expect(res.status).toBe(200);
    expect((await request(app).post("/auth/signup").send({ email: email.toUpperCase(), password: "password123", name: "X", age15: true })).status).toBe(409);
  });

  it("« _ » in an address only matches itself", async () => {
    const n = Date.now();
    await signup(app, { email: `jeanxa${n}@passerelle.test` });
    const res = await request(app).post("/auth/login").send({ email: `jean_a${n}@passerelle.test`, password: "password123" });
    expect(res.status).toBe(401);
  });
});

describe("a family changing hands", () => {
  it("moves the shared accounts, birthdays, goal, children's Cervelle profiles and settings too", async () => {
    const owner = await account("Anaïs");
    const heir = await account("Marc");
    await prisma.user.update({ where: { id: heir.id }, data: { familyOwnerId: owner.id, familyRole: "full" } });
    await prisma.user.update({ where: { id: owner.id }, data: { schoolZone: "A", outingCity: "Lyon", birthdayRemindDays: 3 } });
    await request(app).post("/splits").set(owner.auth).send({ name: "Vacances", participants: [{ name: "A" }, { name: "B" }] });
    const contact = (await request(app).post("/birthdays/contacts").set(owner.auth).send({ name: "Mamie", birthday: "1950-05-04", yearKnown: true })).body.contact;
    await request(app).post("/birthdays/gifts").set(owner.auth).send({ title: "Un livre", contactId: contact.id });
    await prisma.familyGoal.create({ data: { userId: owner.id, title: "Pizza", target: 10 } });
    await prisma.familyGoal.create({ data: { userId: heir.id, title: "Ancien", target: 5 } });
    await prisma.learner.create({ data: { userId: owner.id, name: "Léo", level: "primaire" } });

    expect((await request(app).delete("/auth/me").set(owner.auth).send({ password: "password123", confirmFamily: true })).status).toBe(204);

    const where = { userId: heir.id };
    expect(await prisma.splitGroup.count({ where })).toBe(1);
    expect(await prisma.birthdayContact.count({ where })).toBe(1);
    expect(await prisma.giftIdea.count({ where })).toBe(1);
    expect(await prisma.learner.count({ where })).toBe(1);
    expect(await prisma.familyGoal.findUnique({ where })).toMatchObject({ title: "Pizza" });
    expect(await prisma.user.findUnique({ where: { id: heir.id } })).toMatchObject({ schoolZone: "A", outingCity: "Lyon", birthdayRemindDays: 3 });
  });

  it("joining a family counts and erases shared accounts, birthdays and notes, with their photos", async () => {
    const host = await account("Hôte");
    const code = (await request(app).post("/family/invite").set(host.auth).send({ role: "full" })).body.invite.code;
    const me = await account("Marc");
    const g = (await request(app).post("/splits").set(me.auth).send({ name: "Coloc", participants: [{ name: "A" }, { name: "B" }] })).body.group;
    await prisma.splitExpense.create({ data: { groupId: g.id, title: "Pain", amountCents: 100, paidById: g.participants[0].id, date: new Date(), photoKey: "x/ticket.jpg" } });
    await request(app).post("/birthdays/contacts").set(me.auth).send({ name: "Papi", birthday: "1950-05-04" });
    const ask = await request(app).post("/family/join").set(me.auth).send({ code });
    expect(ask.status).toBe(409);
    expect(ask.body.counts).toMatchObject({ splits: 1, birthdays: 1, notes: 0 });
    const remove = vi.spyOn(storage, "removeObjects").mockResolvedValue(undefined);
    expect((await request(app).post("/family/join").set(me.auth).send({ code, erase: true, password: "password123" })).status).toBe(200);
    expect(remove).toHaveBeenCalledWith(["x/ticket.jpg"]);
    remove.mockRestore();
    expect(await prisma.splitGroup.count({ where: { userId: me.id } })).toBe(0);
    expect(await prisma.birthdayContact.count({ where: { userId: me.id } })).toBe(0);
  });
});

describe("notifications", () => {
  it("each budget's alerts go to the accounts that see that budget", async () => {
    const owner = await account();
    const teen = await account("Léa");
    await prisma.user.update({ where: { id: teen.id }, data: { familyOwnerId: owner.id, familyRole: "planning" } });
    await prisma.notification.createMany({ data: [{ userId: owner.id, title: "Famille" }, { userId: teen.id, title: "Léa" }] });
    const titles = async (auth: Record<string, string>) => (await request(app).get("/notifications").set(auth)).body.notifications.map((n: { title: string }) => n.title);
    expect(await titles(owner.auth)).toEqual(["Famille"]);
    expect(await titles(teen.auth)).toEqual(["Léa"]);
    await request(app).post("/notifications/read-all").set(teen.auth);
    expect(await prisma.notification.count({ where: { userId: owner.id, unread: true } })).toBe(1);
  });
});

describe("tasks", () => {
  it("ignores a member deleted in the meantime, or someone else's, instead of failing", async () => {
    const a = await account();
    const other = await account();
    const leo = await member(a.auth, { name: "Léo" });
    const stranger = await member(other.auth, { name: "Zoé" });
    const res = await request(app).post("/tasks").set(a.auth).send({ ...task, memberIds: [leo.id, leo.id, "parti", stranger.id] });
    expect(res.status).toBe(201);
    expect(res.body.task.memberIds).toEqual([leo.id]);
    const recipe = await request(app).post("/recipes").set(a.auth).send({ title: "Soupe", memberIds: ["parti"] });
    expect(recipe.status).toBe(201);
  });

  it("an appointment moved to another weekday keeps date and day together", async () => {
    const a = await account();
    const t = (await request(app).post("/tasks").set(a.auth).send({ ...task, appointmentDate: "2027-01-06" })).body.task;
    const moved = (await request(app).patch(`/tasks/${t.id}`).set(a.auth).send({ weekday: 4 })).body.task;
    expect(moved).toMatchObject({ weekday: 4, appointmentDate: "2027-01-08" });
    expect(moved.date.slice(0, 10)).toBe("2027-01-08");
  });

  it("refuses a date that doesn't exist with a clear message", async () => {
    const a = await account();
    const res = await request(app).post("/tasks").set(a.auth).send({ ...task, appointmentDate: "2027-13-45" });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/date/);
  });
});

describe("members", () => {
  it("the birthday gives the age, so it grows; a typed age only serves without it", () => {
    const now = new Date("2027-06-01T12:00:00Z");
    expect(memberAge({ age: 9, birthday: new Date("2016-05-10T12:00:00Z") }, now)).toBe(11);
    expect(memberAge({ age: 9, birthday: null }, now)).toBe(9);
    expect(memberAge({ age: null, birthday: null }, now)).toBeNull();
  });

  it("renaming a member updates the initials", async () => {
    const a = await account();
    const m = await member(a.auth, { name: "Léo" });
    expect((await request(app).patch(`/members/${m.id}`).set(a.auth).send({ name: "Zoé" })).body.member.initials).toBe("ZO");
  });

  it("changing a contact's name keeps the known year and the relation", async () => {
    const a = await account();
    const c = (await request(app).post("/birthdays/contacts").set(a.auth).send({ name: "Mami", birthday: "1950-05-04", yearKnown: true, relation: "Grand-mère" })).body.contact;
    const res = await request(app).patch(`/birthdays/contacts/${c.id}`).set(a.auth).send({ name: "Mamie" });
    expect(res.body.contact).toMatchObject({ name: "Mamie", birthday: "1950-05-04", yearKnown: true, relation: "Grand-mère" });
  });
});

describe("meals", () => {
  it("a planned meal keeps the dish's name when its recipe is deleted", async () => {
    const a = await account();
    const r = (await request(app).post("/recipes").set(a.auth).send({ title: "Gratin" })).body.recipe;
    await request(app).post("/meals").set(a.auth).send({ weekday: 1, type: "dîner", title: "", recipeId: r.id });
    await request(app).delete(`/recipes/${r.id}`).set(a.auth);
    expect((await request(app).get("/meals").set(a.auth)).body.meals).toMatchObject([{ title: "Gratin", recipeId: null }]);
  });
});

describe("stars", () => {
  it("removing a day from the history takes back the series bonus", async () => {
    const a = await account();
    const leo = await member(a.auth, { name: "Léo", age: 9 });
    const week = "2027-01-04";
    for (const weekday of [0, 1, 2]) {
      const t = (await request(app).post("/tasks").set(a.auth).send({ ...task, weekday, stars: 1, memberIds: [leo.id], seriesId: "serie_danse_1" })).body.task;
      await request(app).post("/stars/complete").set(a.auth).send({ taskId: t.id, memberId: leo.id, week });
    }
    expect(await prisma.starCompletion.count({ where: { userId: a.id, bonusKey: { not: null } } })).toBe(1);
    const day = await prisma.starCompletion.findFirst({ where: { userId: a.id, bonusKey: null } });
    await request(app).delete(`/stars/history/${day!.id}`).set(a.auth);
    expect(await prisma.starCompletion.count({ where: { userId: a.id, bonusKey: { not: null } } })).toBe(0);
  });
});

describe("budget", () => {
  it("importing a statement raises the cap alert", async () => {
    const a = await account();
    await prisma.user.update({ where: { id: a.id }, data: { budgetUntil: new Date(Date.now() + 86_400_000) } });
    await prisma.categoryBudget.create({ data: { userId: a.id, category: "courses", limitCents: 1000 } });
    await request(app).post("/statements/import").set(a.auth).send({ rows: [{ date: parisDay(), label: "Lidl", amountCents: 1500, category: "courses" }] });
    expect(await prisma.capAlert.count({ where: { userId: a.id, category: "courses" } })).toBeGreaterThan(0);
  });

  it("shared accounts refuse an impossible date, and forget a remembered split with someone who left", async () => {
    const a = await account();
    const g = (await request(app).post("/splits").set(a.auth).send({ name: "Week-end", participants: [{ name: "A" }, { name: "B" }, { name: "C" }] })).body.group;
    const [p1, , p3] = g.participants;
    const bad = await request(app).post(`/splits/${g.id}/expenses`).set(a.auth).send({ title: "Pain", amountCents: 100, paidById: p1.id, date: "2027-02-31", shares: [{ participantId: p1.id, value: 1 }] });
    expect(bad.status).toBe(400);
    await request(app).patch(`/splits/${g.id}`).set(a.auth).send({ defaultSplit: { mode: "shares", values: { [p1.id]: 1, [p3.id]: 2 } } });
    const res = await request(app).delete(`/splits/${g.id}/participants/${p3.id}`).set(a.auth);
    expect(res.body.group.defaultSplit).toBeNull();
  });
});

describe("child accounts", () => {
  it("the same rules apply whatever the case of the address", () => {
    expect(childAllowed("POST", "/Stars/rewards")).toBe(false);
    expect(childAllowed("GET", "/SPLITS")).toBe(false);
    expect(childAllowed("POST", "/stars/rewards/abc/request")).toBe(true);
  });
});

describe("shared accounts web page", () => {
  /** La fonction `split` de la page, sortie de son script. */
  const run = (mode: string, initial: Record<string, number>, values: Record<string, number>, cents: number) => {
    const src = renderSplitPage("jeton").match(/function split\(cents\) \{[\s\S]*?\n {2}\}/)![0];
    return new Function("mode", "initial", "values", "cents", `${src}; return split(cents);`)(mode, initial, values, cents) as { mode: string; shares: { participantId: string; value: number }[] };
  };

  it("has a script the browser can read", () => {
    const script = renderSplitPage("jeton").match(/<script>([\s\S]*)<\/script>/)![1];
    expect(() => new Function(script)).not.toThrow();
  });

  it("keeps a split that still adds up, scales it otherwise, and falls back to equal parts", () => {
    expect(run("percent", { a: 7000, b: 3000 }, { a: 7000, b: 3000 }, 500).mode).toBe("percent");
    expect(run("amount", { a: 700, b: 300 }, { a: 700, b: 300 }, 2000)).toMatchObject({ mode: "shares", shares: [{ value: 700 }, { value: 300 }] });
    expect(run("percent", { a: 5000, b: 3000, c: 2000 }, { a: 5000, b: 3000 }, 500).mode).toBe("shares");
    expect(run("amount", { a: 1000 }, { a: 1000, b: 1 }, 1000)).toMatchObject({ mode: "equal", shares: [{ value: 1 }, { value: 1 }] });
    expect(run("shares", { a: 2 }, { a: 2, b: 1 }, 1000)).toMatchObject({ mode: "shares", shares: [{ value: 2 }, { value: 1 }] });
  });
});
