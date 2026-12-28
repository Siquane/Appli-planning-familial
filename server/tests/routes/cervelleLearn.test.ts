import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { app } from "../../src/index";
import { env } from "../../src/env";
import { prisma } from "../../src/db";
import * as ai from "../../src/services/cervelleAi";
import { addDays, mondayOf, parisDay } from "../../src/lib/cervelle/days";
import { setPushSender, type PushMessage } from "../../src/lib/familyAlerts";
import { authHeader, signup } from "../helpers";

async function parentWithChild(grade = "CE2") {
  const { accessToken } = await signup(app);
  const auth = authHeader(accessToken);
  const created = await request(app).post("/cervelle/learners").set(auth).send({ name: "Jules", level: "primaire", grade });
  return { auth, learnerId: created.body.learner.id as string };
}

beforeEach(() => {
  env.anthropicApiKey = "test-key";
});
afterEach(() => {
  env.anthropicApiKey = "";
  vi.restoreAllMocks();
  setPushSender(null);
});

describe("Cervelle — dictée", () => {
  it("writes sentences from typed words, finds the words to review, pays stars once finished", async () => {
    vi.spyOn(ai, "writeDictation").mockResolvedValue({ words: ["château", "très"], sentences: ["Le château est très grand.", "Il est très vieux."] });
    const { auth, learnerId } = await parentWithChild();
    expect((await request(app).post(`/cervelle/learners/${learnerId}/dictations`).set(auth).send({ words: ["château"] })).status).toBe(400);
    const created = await request(app).post(`/cervelle/learners/${learnerId}/dictations`).set(auth).send({ words: ["château, très"] });
    expect(created.status).toBe(201);
    const id = created.body.dictation.id as string;
    expect(created.body.dictation.sentences).toHaveLength(2);

    const first = await request(app).post(`/cervelle/learners/${learnerId}/dictations/${id}/answer`).set(auth).send({ index: 0, typed: "Le chateau est très grand" });
    expect(first.body.dictation.sentences[0].missed).toEqual(["château"]);
    expect(first.body.stars).toBe(0);
    const second = await request(app).post(`/cervelle/learners/${learnerId}/dictations/${id}/answer`).set(auth).send({ index: 1, typed: "Il est très vieux." });
    expect(second.body.dictation).toMatchObject({ finished: true, toReview: ["château"] });
    expect(second.body.stars).toBe(2);
    // Corriger une phrase ne paie pas deux fois.
    const again = await request(app).post(`/cervelle/learners/${learnerId}/dictations/${id}/answer`).set(auth).send({ index: 0, typed: "Le château est très grand." });
    expect(again.body.stars).toBe(0);
    expect(again.body.dictation.toReview).toEqual([]);
  });
});

describe("Cervelle — carte mentale", () => {
  it("is drawn once by the AI, then kept; a branch has its own mini-quiz", async () => {
    const { auth, learnerId } = await parentWithChild();
    const revision = await prisma.revision.create({ data: { learnerId, title: "Les volcans", subject: "Sciences", status: "ready", sheets: [] } });
    const a = await prisma.notion.create({ data: { revisionId: revision.id, title: "Le magma" } });
    const b = await prisma.notion.create({ data: { revisionId: revision.id, title: "Les éruptions" } });
    for (const n of [a, b]) for (let i = 0; i < 4; i++) await prisma.question.create({ data: { revisionId: revision.id, notionId: n.id, type: "qcm", prompt: `${n.title} ${i}`, choices: ["x", "y"], answer: "0" } });
    const spy = vi.spyOn(ai, "makeMindMap").mockResolvedValue({ centre: "Les volcans", branches: [{ title: "Dedans", notionIds: [a.id], ideas: ["Roche fondue"] }] });
    const map = await request(app).get(`/cervelle/learners/${learnerId}/revisions/${revision.id}/mindmap`).set(auth);
    expect(map.status).toBe(200);
    expect(map.body.map.branches[0].title).toBe("Dedans");
    await request(app).get(`/cervelle/learners/${learnerId}/revisions/${revision.id}/mindmap`).set(auth);
    expect(spy).toHaveBeenCalledTimes(1);

    const quiz = await request(app).get(`/cervelle/learners/${learnerId}/quiz?mode=qcm&revisionId=${revision.id}&notionIds=${a.id}`).set(auth);
    expect(quiz.body.questions).toHaveLength(3);
    expect(quiz.body.questions.every((q: { notionId: string }) => q.notionId === a.id)).toBe(true);
  });
});

describe("Cervelle — calcul mental", () => {
  it("starts from the class, goes up after 3 good runs, keeps a record; a parent picks tables", async () => {
    const { auth, learnerId } = await parentWithChild("CE2");
    const state = (await request(app).get(`/cervelle/learners/${learnerId}/mental`).set(auth)).body;
    expect(state).toMatchObject({ level: 3, streak: 0, record: null });
    expect(state.problems).toHaveLength(10);
    const answers = state.problems.map((p: { prompt: string; answer: number }) => ({ ...p, typed: String(p.answer).replace(".", ",") }));

    let r = await request(app).post(`/cervelle/learners/${learnerId}/mental/runs`).set(auth).send({ level: 3, answers, seconds: 60 });
    expect(r.body).toMatchObject({ correct: 10, total: 10, leveledUp: false, newRecord: true, stars: 1 });
    r = await request(app).post(`/cervelle/learners/${learnerId}/mental/runs`).set(auth).send({ level: 3, answers, seconds: 70 });
    expect(r.body).toMatchObject({ newRecord: false, stars: 0 });
    r = await request(app).post(`/cervelle/learners/${learnerId}/mental/runs`).set(auth).send({ level: 3, answers, seconds: 50 });
    expect(r.body).toMatchObject({ leveledUp: true, newRecord: true });
    expect(r.body.state).toMatchObject({ level: 4, streak: 0, record: null });

    const set = await request(app).put(`/cervelle/learners/${learnerId}/mental`).set(auth).send({ tables: [7, 8, 7] });
    expect(set.body.tables).toEqual([7, 8]);
  });
});

describe("Cervelle — journal de fierté", () => {
  it("collects the week, is sent to the parents once and has a public page", async () => {
    const { auth, learnerId } = await parentWithChild();
    const today = parisDay();
    await prisma.journalEntry.create({ data: { learnerId, day: today, mood: 5, learned: "Les fractions", proud: "J'ai fini mon exposé <b>" } });
    const revision = await prisma.revision.create({ data: { learnerId, title: "R", status: "ready" } });
    await prisma.notion.create({ data: { revisionId: revision.id, title: "Le pluriel des noms", mastery: "mastered", masteredAt: new Date() } });

    // Dimanche soir à Paris (23 h 30) : dans sa semaine, pas dans la suivante.
    await prisma.notion.create({ data: { revisionId: revision.id, title: "Dimanche soir", mastery: "mastered", masteredAt: new Date("2026-12-13T22:30:00Z") } });
    const notionsOf = async (week: string) => (await request(app).get(`/cervelle/learners/${learnerId}/pride?week=${week}`).set(auth)).body.pride.notions;
    expect(await notionsOf("2026-12-07")).toEqual(["Dimanche soir"]);
    expect(await notionsOf("2026-12-14")).toEqual([]);

    const pride = (await request(app).get(`/cervelle/learners/${learnerId}/pride`).set(auth)).body.pride;
    expect(pride).toMatchObject({ week: mondayOf(today), notions: ["Le pluriel des noms"], sent: false });
    expect(pride.proud[0].text).toContain("exposé");

    const sent = await request(app).post(`/cervelle/learners/${learnerId}/pride`).set(auth).send({ message: "Je suis content !" });
    expect(sent.body).toMatchObject({ stars: 1, pride: { sent: true, message: "Je suis content !" } });
    expect((await request(app).post(`/cervelle/learners/${learnerId}/pride`).set(auth).send({ message: "Encore" })).body.stars).toBe(0);

    const page = await request(app).get(sent.body.pride.sharePath);
    expect(page.status).toBe(200);
    expect(page.text).toContain("Le journal de fierté de Jules");
    expect(page.text).toContain("Le pluriel des noms");
    expect(page.text).toContain("&lt;b&gt;");
    expect((await request(app).get("/f/nopenopenopenopenope")).status).toBe(404);

    await request(app).post(`/cervelle/learners/${learnerId}/pride/seen`).set(auth);
    expect((await request(app).get(`/cervelle/learners/${learnerId}/pride`).set(auth)).body.pride.seen).toBe(true);
  });

  it("lets a parent answer the prides they choose: the child is told once, reads them, the public page stays silent", async () => {
    const sent: PushMessage[] = [];
    setPushSender(async (m) => {
      sent.push(...m);
    });
    const { auth, learnerId } = await parentWithChild();
    const url = `/cervelle/learners/${learnerId}/pride`;
    const code = (await request(app).post(`/cervelle/learners/${learnerId}/code`).set(auth)).body.code as string;
    const child = authHeader((await request(app).post("/cervelle/child/login").send({ code })).body.token);
    await prisma.learnerDevice.updateMany({ where: { learnerId }, data: { pushToken: `ExponentPushToken[${learnerId}]` } });
    const toChild = () => sent.filter((m) => m.to === `ExponentPushToken[${learnerId}]`);
    // Une semaine passée : lundi, mardi et mercredi ; rien d'écrit le jeudi.
    const week = mondayOf(addDays(parisDay(), -7));
    const [mon, tue, wed, thu] = [0, 1, 2, 3].map((n) => addDays(week, n));
    await prisma.journalEntry.createMany({ data: [mon, tue, wed].map((day) => ({ learnerId, day, mood: 5, proud: `Fierté du ${day}` })) });
    const reply = (day: string, body: object) => request(app).put(`${url}/replies/${day}`).set(auth).send(body);
    const read = async () => (await request(app).get(`/cervelle/learners/me/pride?week=${week}`).set(child)).body.pride;

    // Pas de page envoyée : rien à quoi répondre.
    expect((await reply(mon, { emoji: "👏" })).status).toBe(404);
    const page = (await request(app).post(`/cervelle/learners/me/pride?week=${week}`).set(child).send({ message: "Coucou" })).body.pride;
    expect(page.replies).toEqual([]);

    expect((await reply(mon, { emoji: "🤖" })).status).toBe(400);
    expect((await reply(mon, { text: "a".repeat(301) })).status).toBe(400);
    expect((await reply(thu, { emoji: "👏" })).status).toBe(404);
    expect((await reply("hier", { emoji: "👏" })).status).toBe(404);
    expect((await request(app).put(`/cervelle/learners/me/pride/replies/${mon}`).set(child).send({ emoji: "👏" })).status).toBe(403);

    // Deux fiertés sur trois, à la suite : une seule notification.
    await reply(mon, { emoji: "💛", text: "Bravo mon grand" });
    const two = await reply(wed, { emoji: "👏" });
    expect(two.body.replies).toMatchObject([
      { day: mon, emoji: "💛", text: "Bravo mon grand", mine: true, seen: false },
      { day: wed, emoji: "👏", text: "", mine: true },
    ]);
    expect(toChild()).toHaveLength(1);
    expect(toChild()[0].data.url).toBe(`/fierte?week=${week}`);

    // On répond aussi à « j'ai appris… » : à part des fiertés du même jour, pour les anciennes versions de l'appli.
    await prisma.journalEntry.update({ where: { learnerId_day: { learnerId, day: mon } }, data: { learned: "Les volcans" } });
    const note = await reply(mon, { kind: "learned", text: "Tu me racontes ?" });
    expect(note.body.journalReplies).toMatchObject([{ day: mon, emoji: "", text: "Tu me racontes ?", mine: true }]);
    expect(note.body.replies).toHaveLength(2);
    expect((await reply(wed, { kind: "learned", text: "Et ça ?" })).status).toBe(404);
    expect((await read()).journalReplies).toMatchObject([{ text: "Tu me racontes ?", seen: false }]);

    // Le parent qui regarde ne marque pas les réponses comme lues ; l'enfant, si.
    await request(app).post(`${url}/replies/seen?week=${week}`).set(auth);
    expect((await request(app).get("/cervelle/learners/me/pride/replies/unseen").set(child)).body.unseen).toMatchObject({ week });
    expect((await read()).replies).toMatchObject([{ text: "Bravo mon grand", mine: false }, { emoji: "👏" }]);
    await request(app).post(`/cervelle/learners/me/pride/replies/seen?week=${week}`).set(child);
    expect((await request(app).get("/cervelle/learners/me/pride/replies/unseen").set(child)).body.unseen).toBeNull();

    // Changer son mot : à relire, sans nouvelle notification. Vide : la réponse est retirée.
    expect((await reply(mon, { emoji: "🎉", text: "Quel travail !" })).body.replies[0]).toMatchObject({ emoji: "🎉", text: "Quel travail !", seen: false });
    expect((await reply(wed, { emoji: "", text: " " })).body.replies).toHaveLength(1);
    expect(toChild()).toHaveLength(1);

    const pub = await request(app).get(page.sharePath);
    expect(pub.text).toContain("Coucou");
    expect(pub.text).not.toContain("Quel travail !");
    expect(pub.text).not.toContain("Tu me racontes ?");
    // Rien à montrer : pas de « 0 notion apprise » ni de « 0 minutes ».
    expect(pub.text).not.toContain("<b>0</b>notion");
    expect(pub.text).not.toContain("<b>0</b>minute");

    // Une autre famille n'y a pas accès.
    expect((await request(app).put(`${url}/replies/${mon}`).set(authHeader((await signup(app)).accessToken)).send({ emoji: "👏" })).status).toBe(404);
  });
});
