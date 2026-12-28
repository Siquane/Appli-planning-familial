import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { app } from "../../src/index";
import { env } from "../../src/env";
import { prisma } from "../../src/db";
import { processExam, processRevision } from "../../src/routes/cervelle";
import { postcard } from "../../src/routes/cervelleHolidays";
import * as ai from "../../src/services/cervelleAi";
import { addDays, parisDay, weekdayOf } from "../../src/lib/cervelle/days";
import { authHeader, signup } from "../helpers";

const sub = (titre: string) => ({
  titre,
  origine: "cours" as const,
  fiche: { essentiel: `${titre}.`, points: [], vocabulaire: [], exemple: "", retenir: "" },
  questions: [0, 1, 2, 3, 4].map((i) => ({ type: "vrai_faux" as const, enonce: `${titre} ${i} ?`, choix: [], reponse: "vrai", reponses_acceptees: [], elements: [], explication: "" })),
});
const generated: ai.GeneratedRevision = {
  lisible: true,
  probleme: "",
  titre: "Les volcans",
  matiere: "SVT",
  icone: "planete",
  resume: "",
  chapitre_programme: "",
  notions: [{ titre: "Volcans", sous_notions: [sub("Le magma"), sub("La lave")] }],
};

async function family() {
  const { accessToken } = await signup(app);
  const auth = authHeader(accessToken);
  const learnerId = (await request(app).post("/cervelle/learners").set(auth).send({ name: "Léa", level: "college", grade: "5e", color: "menthe" })).body.learner.id as string;
  return { auth, learnerId, url: `/cervelle/learners/${learnerId}` };
}

/** A revision prepared like the real ones (Claude is mocked). */
async function revisionOf(learnerId: string) {
  vi.spyOn(ai, "generateRevision").mockResolvedValue(generated);
  const { id } = await prisma.revision.create({ data: { learnerId } });
  await processRevision(id, [], { level: "college", grade: "5e" }, { title: "", subject: "" });
  return id;
}

beforeEach(() => {
  env.anthropicApiKey = "test-key";
});
afterEach(() => {
  env.anthropicApiKey = "";
  vi.restoreAllMocks();
});

describe("Cervelle — un changement ne touche qu'à ce qui est envoyé", () => {
  it("keeps the class and colour of a child who is renamed, and a task's or habit's settings", async () => {
    const { auth, url } = await family();
    expect((await request(app).patch(url).set(auth).send({ name: "Léa B." })).body.learner).toMatchObject({ name: "Léa B.", grade: "5e", color: "menthe" });

    const todo = (await request(app).post(`${url}/todos`).set(auth).send({ title: "DM", urgent: true, important: false, dueDay: "2099-01-01" })).body.todo;
    expect((await request(app).patch(`${url}/todos/${todo.id}`).set(auth).send({ title: "DM de maths" })).body.todo).toMatchObject({ title: "DM de maths", urgent: true, important: false, dueDay: "2099-01-01" });
    expect((await request(app).patch(`${url}/todos/${todo.id}`).set(auth).send({ dueDay: "2099-02-31" })).status).toBe(400);

    const habit = (await request(app).post(`${url}/habits`).set(auth).send({ title: "Lire", emoji: "📖", color: "corail", days: [0, 2] })).body.habit;
    await request(app).patch(`${url}/habits/${habit.id}`).set(auth).send({ title: "Lire le soir" });
    expect((await request(app).get(`${url}/habits`).set(auth)).body.habits[0]).toMatchObject({ title: "Lire le soir", emoji: "📖", color: "corail", days: [0, 2] });
  });
});

describe("Cervelle — une révision préparée à nouveau", () => {
  it("keeps when a notion was learned, and closes the quizzes and duels nobody could finish", async () => {
    const { auth, learnerId, url } = await family();
    const friend = (await request(app).post("/cervelle/learners").set(auth).send({ name: "Tom", level: "college" })).body.learner.id as string;
    const id = await revisionOf(learnerId);
    const learnedAt = new Date("2026-12-01T10:00:00Z");
    await prisma.notion.updateMany({ where: { revisionId: id, title: "Le magma" }, data: { mastery: "mastered", masteredAt: learnedAt } });
    await prisma.revision.update({ where: { id }, data: { mindMap: { centre: "x", branches: [] } } });
    expect((await request(app).post(`${url}/teach`).set(auth).send({ revisionId: id })).status).toBe(201);
    const duel = (await request(app).post(`${url}/duels`).set(auth).send({ friendId: friend, revisionId: id })).body.duel.id as string;

    await processRevision(id, [], { level: "college", grade: "5e" }, { title: "", subject: "" }, { photoKeys: ["a"], newKeys: ["b"] });

    expect(await prisma.notion.findFirst({ where: { revisionId: id, title: "Le magma" } })).toMatchObject({ mastery: "mastered", masteredAt: learnedAt });
    expect((await prisma.revision.findUniqueOrThrow({ where: { id } })).mindMap).toBeNull();
    expect((await request(app).get("/cervelle/teach/pending").set(auth)).body.quizzes).toEqual([]);
    const over = await request(app).get(`/cervelle/learners/${friend}/duels/${duel}`).set(auth);
    expect(over.status).toBe(410);
    expect(over.body.error).toContain("Lance un nouveau défi");
  });

  it("gives the fiches back when adding pages was cut off, and says « échec » when there were none", async () => {
    const { auth, learnerId, url } = await family();
    const id = await revisionOf(learnerId);
    const empty = await prisma.revision.create({ data: { learnerId } });
    await prisma.$executeRaw`UPDATE "Revision" SET "status" = 'processing', "updatedAt" = now() - interval '1 day' WHERE "learnerId" = ${learnerId}`;
    const cards = (await request(app).get(`${url}/revisions`).set(auth)).body.revisions as { id: string; status: string; error: string }[];
    expect(cards.find((r) => r.id === id)).toMatchObject({ status: "ready", error: expect.stringContaining("nouvelles pages") });
    expect(cards.find((r) => r.id === empty.id)?.status).toBe("failed");
  });

  it("drops old quizzes without questions, and lets a parent answer what is left", async () => {
    const { auth, learnerId, url } = await family();
    const id = await revisionOf(learnerId);
    await prisma.teachQuiz.create({ data: { learnerId, revisionId: id, questionIds: ["gone1", "gone2", "gone3"] } });
    expect((await request(app).get("/cervelle/teach/pending").set(auth)).body.quizzes).toEqual([]);

    const quiz = (await request(app).post(`${url}/teach`).set(auth).send({ revisionId: id })).body.quiz;
    await prisma.question.delete({ where: { id: quiz.questions[0].id } });
    const done = await request(app).post(`/cervelle/teach/${quiz.id}/answers`).set(auth).send({ answers: ["0", "0", "0", "0"] });
    expect(done.body.quiz).toMatchObject({ answered: true, score: 4, total: 4 });
  });
});

describe("Cervelle — quiz, copies et assistant", () => {
  it("replays only the missed notions, whatever the mode", async () => {
    const { auth, learnerId, url } = await family();
    const id = await revisionOf(learnerId);
    const magma = await prisma.notion.findFirstOrThrow({ where: { revisionId: id, title: "Le magma" } });
    const quiz = async (q: string) => (await request(app).get(`${url}/quiz?${q}&notionIds=${magma.id}`).set(auth)).body.questions as { notionId: string }[];
    for (const q of [`mode=interro&revisionId=${id}`, `mode=qcm&replay=1&revisionId=${id}`, "mode=a_revoir"]) {
      const list = await quiz(q);
      expect(list).toHaveLength(3);
      expect(list.every((x) => x.notionId === magma.id)).toBe(true);
    }
  });

  it("leaves the notions of other lessons alone when a copy has no revision", async () => {
    const { learnerId } = await family();
    const id = await revisionOf(learnerId);
    const notion = await prisma.notion.findFirstOrThrow({ where: { revisionId: id, title: "Le magma" } });
    vi.spyOn(ai, "analyzeExam").mockResolvedValue({ note: "", resume: "", points_forts: [], conseils: [], erreurs: [{ question: "", reponse_eleve: "", correction: "", explication: "", notion_id: notion.id }] });
    const exam = await prisma.examReview.create({ data: { learnerId } });
    await processExam(exam.id, [], { level: "college", grade: "" }, null);
    expect((await prisma.examReview.findUniqueOrThrow({ where: { id: exam.id } })).status).toBe("ready");
    expect((await prisma.notion.findUniqueOrThrow({ where: { id: notion.id } })).mastery).toBe("new");
  });

  it("says that an old copy or Brevet paper was cut off", async () => {
    const { auth, learnerId, url } = await family();
    const createdAt = new Date(Date.now() - 86_400_000);
    await prisma.examReview.create({ data: { learnerId, createdAt } });
    await prisma.brevetSubject.create({ data: { learnerId, subject: "maths", title: "S", exercises: [], createdAt } });
    expect((await request(app).get(`${url}/exam-reviews`).set(auth)).body.examReviews[0].status).toBe("failed");
    expect((await request(app).get(`${url}/brevet`).set(auth)).body.sujets[0].status).toBe("failed");
  });

  it("answers long conversations, always starting with the child's turn", async () => {
    const { auth, url } = await family();
    const spy = vi.spyOn(ai, "assistantReply").mockResolvedValue("Oui !");
    const messages = Array.from({ length: 41 }, (_, i) => ({ role: i % 2 ? "assistant" : "user", text: i % 2 ? "x".repeat(3000) : `Question ${i}` }));
    expect((await request(app).post(`${url}/assistant`).set(auth).send({ messages })).status).toBe(200);
    const { turns } = spy.mock.calls[0][0];
    expect(turns[0].role).toBe("user");
    expect(turns.at(-1)).toEqual({ role: "user", text: "Question 40" });
  });
});

describe("Cervelle — agenda et routines", () => {
  it("syncs one-day slots as appointments and removes their copy from the planning", async () => {
    const { auth, learnerId, url } = await family();
    const memberId = (await request(app).post("/members").set(auth).send({ name: "Léa", tint: "accent" })).body.member.id as string;
    await request(app).patch(url).set(auth).send({ memberId });
    const day = addDays(parisDay(), 10);
    const event = (await request(app).post(`${url}/agenda/events`).set(auth).send({ title: "Interro", kind: "interro", day, start: "08:00", end: "09:00" })).body.event;
    await request(app).post("/tasks").set(auth).send({ title: "Dentiste", category: "Santé", weekday: weekdayOf(day), time: "17:00", duration: 30, appointmentDate: day, memberIds: [memberId] });
    await request(app).post("/tasks").set(auth).send({ title: "Judo", category: "Sport", weekday: 3, time: "17:00", duration: 60, recurring: false, memberIds: [memberId] });
    await request(app).post(`${url}/agenda/sync`).set(auth).send({});
    expect(await prisma.task.findFirst({ where: { title: "Interro", members: { some: { memberId } } } })).toMatchObject({ appointmentDate: day, recurring: false });
    expect(await prisma.studyEvent.findFirst({ where: { learnerId, title: "Dentiste" } })).toMatchObject({ day, weekday: null });
    expect(await prisma.studyEvent.findFirst({ where: { learnerId, title: "Judo" } })).toMatchObject({ day: null, weekday: 3 });

    await request(app).delete(`${url}/agenda/events/${event.id}`).set(auth);
    expect(await prisma.task.count({ where: { title: "Interro", members: { some: { memberId } } } })).toBe(0);
    // A slot that comes from Passerelle: the family's task stays.
    const dentist = await prisma.studyEvent.findFirstOrThrow({ where: { learnerId, title: "Dentiste" } });
    await request(app).delete(`${url}/agenda/events/${dentist.id}`).set(auth);
    expect(await prisma.task.count({ where: { title: "Dentiste", members: { some: { memberId } } } })).toBe(1);
  });

  it("keeps every step ticked at the same time", async () => {
    const { auth, url } = await family();
    const steps = Array.from({ length: 6 }, (_, i) => ({ id: `s${i}`, emoji: "🪥", label: `Étape ${i}` }));
    await request(app).put(`${url}/routines/matin`).set(auth).send({ steps });
    await Promise.all(steps.map((s) => request(app).post(`${url}/routines/matin/check`).set(auth).send({ stepId: s.id, on: true })));
    const matin = async () => (await request(app).get(`${url}/routines`).set(auth)).body.routines[0];
    expect(await matin()).toMatchObject({ done: true, rewarded: true });
    await request(app).post(`${url}/routines/matin/check`).set(auth).send({ stepId: "s2", on: false });
    expect((await matin()).checked).toHaveLength(5);
  });
});

describe("Cervelle — vacances, bilan et famille", () => {
  it("counts what was learned during the holidays only, last evening included", async () => {
    const { learnerId } = await family();
    const id = await revisionOf(learnerId);
    const learned = (title: string, at: string) => prisma.notion.updateMany({ where: { revisionId: id, title }, data: { mastery: "mastered", masteredAt: new Date(at) } });
    await learned("Le magma", "2026-11-01T22:30:00Z"); // 23 h 30 in Paris, last day.
    await learned("La lave", "2026-10-16T21:30:00Z"); // 23 h 30 the evening before.
    expect((await postcard(learnerId, { start: "2026-10-17", end: "2026-11-01" })).learned).toBe(1);
  });

  it("refuses days that don't exist, and shows a streak that ended as 0", async () => {
    const { auth, learnerId, url } = await family();
    expect((await request(app).post(`${url}/holidays`).set(auth).send({ start: "2099-02-30", end: "2099-03-02" })).status).toBe(400);
    await prisma.learner.update({ where: { id: learnerId }, data: { streak: 9, lastStudyDay: "2026-01-05", streakFreezes: 0, holidayAuto: false } });
    expect((await request(app).get(`${url}/weekly?week=2026-02-31`).set(auth)).body.streak).toBe(0);
  });

  it("brings a parent's children along when they join a family with full access", async () => {
    const owner = authHeader((await signup(app)).accessToken);
    const code = (await request(app).post("/family/invite").set(owner).send({ role: "full" })).body.invite.code as string;
    const { auth, learnerId } = await family();
    expect((await request(app).post("/family/join").set(auth).send({ code })).status).toBe(200);
    for (const who of [owner, auth]) {
      const list = (await request(app).get("/cervelle/learners").set(who)).body.learners as { id: string }[];
      expect(list.map((l) => l.id)).toEqual([learnerId]);
    }
  });

  it("doesn't take a Passerelle child account for a parent", async () => {
    const { accessToken, user } = await signup(app);
    const owner = await signup(app);
    await prisma.user.update({ where: { id: user.id }, data: { familyOwnerId: owner.user.id, familyRole: "child" } });
    expect((await request(app).get("/cervelle/learners").set(authHeader(accessToken))).status).toBe(403);
  });
});
