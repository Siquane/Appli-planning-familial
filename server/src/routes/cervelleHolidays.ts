import type { Learner } from "@prisma/client";
import type { Request, Response, Router } from "express";
import { z } from "zod";
import { prisma } from "../db";
import { addDays, beforeParisDay, parisDay } from "../lib/cervelle/days";
import { dressForHoliday, holidayState, mergePeriods, shelteredDays, type HolidayPeriod } from "../lib/cervelle/holidays";
import { shopItem } from "../lib/cervelle/shop";
import { realDay } from "../lib/validation";
import { sendPush } from "../lib/familyAlerts";
import { CERVELLE_CHANNEL } from "../lib/cervelle/push";
import { SCHOOL_ZONES, allHolidays, holidaysBetween, type SchoolZone } from "../lib/schoolHolidays";

// Mode vacances : les vacances d'un enfant (vacances scolaires de la zone de
// la famille, sauf si le parent les a coupées pour lui, et jours ajoutés par
// un parent), ce qu'elles font à la série, et les réglages du parent.

/** Jours en arrière où l'on regarde les vacances : l'été entier tient dedans. */
const LOOK_BACK = 80;
/** Jours en avant (rappels du téléphone, prochaines vacances). */
const LOOK_AHEAD = 60;

async function familyZone(familyId: string): Promise<SchoolZone | null> {
  const owner = await prisma.user.findUnique({ where: { id: familyId }, select: { schoolZone: true } });
  const raw = owner?.schoolZone ?? "";
  return (SCHOOL_ZONES as readonly string[]).includes(raw) ? (raw as SchoolZone) : null;
}

/** Les périodes de vacances d'un enfant autour de `today`. */
export async function holidayPeriods(learner: Learner, today: string): Promise<HolidayPeriod[]> {
  const from = addDays(today, -LOOK_BACK);
  const to = addDays(today, LOOK_AHEAD);
  const [zone, extra] = await Promise.all([
    learner.holidayAuto ? familyZone(learner.userId) : Promise.resolve(null),
    prisma.learnerHoliday.findMany({ where: { learnerId: learner.id, end: { gte: from }, start: { lte: to } } }),
  ]);
  const school = zone ? holidaysBetween(await allHolidays(), zone, from, to) : [];
  return [
    ...school.map((h) => ({ name: h.name, start: h.start, end: h.end, source: "zone" as const })),
    ...extra.map((h) => ({ name: h.name, start: h.start, end: h.end, source: "parent" as const })),
  ];
}

export interface HolidayContext {
  /** Jours de vacances passés, jusqu'à aujourd'hui : la série y est à l'abri. */
  sheltered: string[];
  view: ReturnType<typeof holidayView>;
}

function holidayView(periods: HolidayPeriod[], today: string, equipped: string[], outfitOff: string | null) {
  const s = holidayState(periods, today);
  // Enlevée pour ces vacances seulement : elle revient aux suivantes.
  const outfitOn = !!s.current && outfitOff !== s.current.start;
  const slotOf = (id: string) => shopItem(id)?.slot;
  return {
    current: s.current && {
      name: s.current.name,
      kind: s.current.kind,
      start: s.current.start,
      end: s.current.end,
      daysLeft: s.current.daysLeft,
      /** Cervelle en tenue de vacances, par-dessus ce que l'enfant porte (sauf s'il l'a enlevée). */
      wear: outfitOn ? dressForHoliday(equipped, s.current.outfit, slotOf) : equipped,
      outfit: s.current.outfit,
      outfitOn,
    },
    soon: s.soon && { name: s.soon.name, start: s.soon.start, end: s.soon.end, inDays: s.soon.inDays },
    ended: s.ended && { name: s.ended.name, start: s.ended.start, end: s.ended.end },
    /** Jours de vacances à venir (60 jours), pour les rappels du téléphone. */
    upcoming: shelteredDays(periods, today, addDays(today, LOOK_AHEAD)),
  };
}

export async function holidayContext(learner: Learner, equipped: string[], today = parisDay()): Promise<HolidayContext> {
  const periods = await holidayPeriods(learner, today);
  return { sheltered: shelteredDays(periods, addDays(today, -LOOK_BACK), today), view: holidayView(periods, today, equipped, learner.holidayOutfitOff) };
}

/** Jours de vacances passés d'un enfant (pour la série). */
export async function shelteredFor(learner: Learner, today = parisDay()): Promise<string[]> {
  return shelteredDays(await holidayPeriods(learner, today), addDays(today, -LOOK_BACK), today);
}

/** La carte postale du retour : ce que l'enfant a fait pendant les vacances (jamais de note). */
export async function postcard(learnerId: string, period: { start: string; end: string }) {
  const inPeriod = (day: string) => day >= period.start && day <= period.end;
  const [sessions, learned] = await Promise.all([
    prisma.studySession.findMany({ where: { learnerId, day: { gte: period.start, lte: period.end } }, select: { day: true } }),
    prisma.notion.findMany({
      where: {
        revision: { learnerId },
        mastery: "mastered",
        masteredAt: { gte: beforeParisDay(period.start), lt: beforeParisDay(addDays(period.end, 2)) },
        children: { none: {} },
      },
      select: { masteredAt: true },
    }),
  ]);
  return { workedDays: new Set(sessions.map((s) => s.day)).size, learned: learned.filter((n) => inPeriod(parisDay(n.masteredAt!))).length };
}

// ─── « C'est les vacances ! » sur le téléphone de l'enfant ──────────────
// Une notification par période de vacances, envoyée par le serveur (il n'a
// pas de minuteur : on vérifie au réveil et à chaque appel, au plus toutes
// les 10 minutes), à partir de 10 h et pendant les 3 premiers jours.

export const HOLIDAY_PUSH = {
  title: "C'est les vacances !",
  body: "Viens réviser un peu ou t'amuser avec Cervelle, quand tu veux. Ta série est à l'abri.",
};
const PUSH_FROM_HOUR = 10;
const PUSH_UNTIL_HOUR = 20;
const PUSH_DAYS = 3;

const parisHour = (d: Date) => Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Paris", hour: "2-digit", hourCycle: "h23" }).format(d));

/** Annonce les vacances aux enfants qui ne l'ont pas encore reçue pour ces vacances. Ne lève jamais d'erreur. */
export async function notifyHolidays(now = new Date()): Promise<number> {
  try {
    const hour = parisHour(now);
    if (hour < PUSH_FROM_HOUR || hour >= PUSH_UNTIL_HOUR) return 0;
    const today = parisDay(now);
    const learners = await prisma.learner.findMany({ where: { devices: { some: { pushToken: { not: null } } } } });
    let sent = 0;
    for (const learner of learners) {
      const cur = holidayState(await holidayPeriods(learner, today), today).current;
      if (!cur || learner.holidayPushFor === cur.start || addDays(cur.start, PUSH_DAYS - 1) < today) continue;
      // Réservé d'abord : deux serveurs ou deux appels n'envoient pas deux fois.
      const claimed = await prisma.learner.updateMany({
        where: { id: learner.id, OR: [{ holidayPushFor: null }, { holidayPushFor: { not: cur.start } }] },
        data: { holidayPushFor: cur.start },
      });
      if (!claimed.count) continue;
      const devices = await prisma.learnerDevice.findMany({ where: { learnerId: learner.id, pushToken: { not: null } }, select: { pushToken: true } });
      await sendPush(devices.map((d) => ({ to: d.pushToken!, ...HOLIDAY_PUSH, data: { url: "/" }, channelId: CERVELLE_CHANNEL, sound: "default" as const })));
      sent++;
    }
    return sent;
  } catch (e) {
    console.error("Cervelle: holiday notification failed", e);
    return 0;
  }
}

let lastCheck = 0;
/** Au plus toutes les 10 minutes, sans attendre (pas pendant les tests). */
export function maybeNotifyHolidays() {
  if (process.env.VITEST || Date.now() - lastCheck < 10 * 60 * 1000) return;
  lastCheck = Date.now();
  void notifyHolidays();
}

interface Deps {
  parentOnly: (req: Request, res: Response, next: () => void) => unknown;
  loadLearner: (req: Request, res: Response) => Promise<Learner | null>;
}

const MAX_DAYS = 70;

const addSchema = z
  .object({
    start: realDay,
    end: realDay,
    name: z.string().trim().max(40).optional(),
  })
  .refine((d) => d.end >= d.start, { message: "Le dernier jour doit venir après le premier." });

export function mountHolidays(router: Router, d: Deps) {
  // Réglages du parent pour un enfant : zone de la famille, suivi des
  // vacances scolaires, jours ajoutés, prochaines vacances.
  router.get("/learners/:learnerId/holidays", d.parentOnly, async (req, res) => {
    const learner = await d.loadLearner(req, res);
    if (!learner) return;
    const today = parisDay();
    const zone = await familyZone(learner.userId);
    const [school, extra] = await Promise.all([
      zone ? allHolidays().then((all) => holidaysBetween(all, zone, today, addDays(today, 400))) : Promise.resolve([]),
      prisma.learnerHoliday.findMany({ where: { learnerId: learner.id, end: { gte: today } }, orderBy: { start: "asc" } }),
    ]);
    // Bilan des dernières vacances (finies depuis 30 jours au plus), sans note.
    const past = mergePeriods(await holidayPeriods(learner, today))
      .filter((p) => p.end < today && p.end >= addDays(today, -30))
      .pop();
    const last = past ? { name: past.name, start: past.start, end: past.end, ...(await postcard(learner.id, past)) } : null;
    res.json({
      zone,
      auto: learner.holidayAuto,
      last,
      school: school.slice(0, 6).map(({ name, start, end }) => ({ name, start, end })),
      extra: extra.map(({ id, name, start, end }) => ({ id, name, start, end })),
    });
  });

  router.put("/learners/:learnerId/holidays/auto", d.parentOnly, async (req, res) => {
    const learner = await d.loadLearner(req, res);
    if (!learner) return;
    const parsed = z.object({ auto: z.boolean() }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Choisis oui ou non." });
    await prisma.learner.update({ where: { id: learner.id }, data: { holidayAuto: parsed.data.auto } });
    res.json({ auto: parsed.data.auto });
  });

  // L'enfant (ou un parent) enlève ou remet la tenue de vacances de Cervelle.
  router.put("/learners/:learnerId/holidays/outfit", async (req, res) => {
    const learner = await d.loadLearner(req, res);
    if (!learner) return;
    const parsed = z.object({ on: z.boolean() }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Ça n'a pas marché. Réessaie dans un instant." });
    const today = parisDay();
    const current = holidayState(await holidayPeriods(learner, today), today).current;
    if (!current) return res.status(409).json({ error: "Les vacances sont finies : Cervelle porte déjà ta tenue." });
    await prisma.learner.update({ where: { id: learner.id }, data: { holidayOutfitOff: parsed.data.on ? null : current.start } });
    res.json({ on: parsed.data.on });
  });

  router.post("/learners/:learnerId/holidays", d.parentOnly, async (req, res) => {
    const learner = await d.loadLearner(req, res);
    if (!learner) return;
    const parsed = addSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message });
    const { start, end } = parsed.data;
    const length = Math.round((Date.parse(`${end}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`)) / 86_400_000) + 1;
    if (length > MAX_DAYS) return res.status(400).json({ error: `${MAX_DAYS} jours au plus d'un coup.` });
    if (end < addDays(parisDay(), -7)) return res.status(400).json({ error: "Ces jours sont trop anciens. Choisis des jours à venir ou de cette semaine." });
    const h = await prisma.learnerHoliday.create({ data: { learnerId: learner.id, start, end, name: parsed.data.name || "Vacances" } });
    res.status(201).json({ holiday: { id: h.id, name: h.name, start: h.start, end: h.end } });
  });

  router.delete("/learners/:learnerId/holidays/:holidayId", d.parentOnly, async (req, res) => {
    const learner = await d.loadLearner(req, res);
    if (!learner) return;
    await prisma.learnerHoliday.deleteMany({ where: { id: String(req.params.holidayId), learnerId: learner.id } });
    res.status(204).end();
  });

  // La zone de vacances scolaires de la famille (la même que dans Passerelle).
  router.put("/holidays/zone", d.parentOnly, async (req, res) => {
    const parsed = z.object({ zone: z.enum(["A", "B", "C", "none"]) }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Choisis la zone A, B ou C." });
    await prisma.user.update({ where: { id: req.cervelle!.familyId }, data: { schoolZone: parsed.data.zone } });
    res.json({ zone: parsed.data.zone === "none" ? null : parsed.data.zone });
  });
}
