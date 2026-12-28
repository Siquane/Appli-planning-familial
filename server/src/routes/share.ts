import { Router } from "express";
import { onDays, touchingDays } from "../lib/multiDay";
import { applyWorkWeeks, familyWorkWeeks } from "../lib/workWeeks";
import { applyHolidayMode, familyHolidayWeekdays } from "../lib/schoolHolidays";
import { z } from "zod";
import { nanoid } from "nanoid";
import { prisma } from "../db";
import { requireAuth } from "../middleware/auth";
import { addDays, mondayOf, parisDay } from "../lib/cervelle/days";
import { isMondayKey } from "../lib/stars";
import { renderSharePage } from "../lib/sharePage";

export const shareRouter = Router();

// Personnes invitées (liste affichée dans l'appli). L'ancien lien unique
// « toute la famille » a été retiré : seuls les liens par membre existent,
// et chacun peut être coupé.
shareRouter.get("/", requireAuth, async (req, res) => {
  const sharedWith = await prisma.sharedPerson.findMany({ where: { userId: req.userId } });
  res.json({ sharedWith });
});

const inviteSchema = z.object({ name: z.string().min(1), role: z.string().default("Invité") });

shareRouter.post("/people", requireAuth, async (req, res) => {
  const parsed = inviteSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message });
  const person = await prisma.sharedPerson.create({ data: { userId: req.userId!, name: parsed.data.name, role: parsed.data.role } });
  res.status(201).json({ person });
});

shareRouter.delete("/people/:id", requireAuth, async (req, res) => {
  const existing = await prisma.sharedPerson.findFirst({ where: { id: String(req.params.id), userId: req.userId } });
  if (!existing) return res.status(404).json({ error: "Introuvable : ça a peut-être été supprimé entre-temps. Actualise l'écran." });
  await prisma.sharedPerson.delete({ where: { id: existing.id } });
  res.status(204).end();
});

// ---------------------------------------------------------------------------
// Liens par membre : la semaine d'une seule personne (nounou, grand-parent…),
// en page web, sans compte.

shareRouter.get("/members", requireAuth, async (req, res) => {
  const members = await prisma.familyMember.findMany({ where: { userId: req.userId! }, orderBy: [{ order: "asc" }, { name: "asc" }] });
  const withTokens = await Promise.all(
    members.map((m) => (m.shareToken ? m : prisma.familyMember.update({ where: { id: m.id }, data: { shareToken: nanoid(16) } }))),
  );
  res.json({ links: withTokens.map((m) => ({ memberId: m.id, name: m.name, token: m.shareToken })) });
});

// Nouveau lien : l'ancien cesse de fonctionner.
shareRouter.post("/members/:id/reset", requireAuth, async (req, res) => {
  const member = await prisma.familyMember.findFirst({ where: { id: String(req.params.id), userId: req.userId! } });
  if (!member) return res.status(404).json({ error: "Introuvable : ça a peut-être été supprimé entre-temps. Actualise l'écran." });
  const updated = await prisma.familyMember.update({ where: { id: member.id }, data: { shareToken: nanoid(16) } });
  res.json({ memberId: updated.id, name: updated.name, token: updated.shareToken });
});

shareRouter.get("/m/:token", async (req, res) => {
  res.set("Cache-Control", "no-store");
  res.set("X-Robots-Tag", "noindex, nofollow");
  const member = await prisma.familyMember.findUnique({ where: { shareToken: req.params.token } });
  if (!member) {
    return res.status(404).type("html").send(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Lien expiré · Passerelle</title><body style="background:#070912;color:#E8F4FF;font-family:system-ui;padding:32px 16px;text-align:center"><p>Ce lien de planning n'est plus valable. Demande un nouveau lien à la famille.</p></body>`);
  }
  const today = parisDay();
  const week = typeof req.query.week === "string" && isMondayKey(req.query.week) ? req.query.week : mondayOf(today);
  const rawTasks = await prisma.task.findMany({
    where: {
      userId: member.userId,
      members: { some: { memberId: member.id } },
      ...touchingDays(week, addDays(week, 6)),
    },
    select: { id: true, title: true, category: true, weekday: true, time: true, duration: true, appointmentDate: true, isEvent: true, allDay: true, location: true, holidayMode: true, holidayTime: true },
  });
  // Jours de vacances scolaires : même planning que dans l'appli (école et sport suspendus…).
  const owner = await prisma.user.findUnique({ where: { id: member.userId }, select: { schoolZone: true } });
  const shown = applyHolidayMode(applyWorkWeeks(onDays(rawTasks, week, addDays(week, 6)), await familyWorkWeeks(member.userId, week)), await familyHolidayWeekdays(owner?.schoolZone, week));
  res.type("html").send(renderSharePage({ memberName: member.name, week, today, tasks: shown, selfPath: `${req.baseUrl}/m/${member.shareToken}` }));
});
