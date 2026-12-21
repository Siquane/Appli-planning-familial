import { Router } from "express";
import { z } from "zod";
import { prisma } from "../db";
import { requireAuth } from "../middleware/auth";
import { addDays, parisDay } from "../lib/cervelle/days";
import { SCHOOL_ZONES, allHolidays, holidaysBetween, type SchoolZone } from "../lib/schoolHolidays";

// Vacances scolaires dans le planning : la zone de la famille (réglée par un
// adulte, gardée sur le compte du créateur) et les périodes autour d'aujourd'hui.

export const schoolHolidaysRouter = Router();
schoolHolidaysRouter.use(requireAuth);

const DAY = /^\d{4}-\d{2}-\d{2}$/;

schoolHolidaysRouter.get("/", async (req, res) => {
  const owner = await prisma.user.findUnique({ where: { id: req.familyId! }, select: { schoolZone: true } });
  const raw = owner?.schoolZone ?? null;
  const zone = (SCHOOL_ZONES as readonly string[]).includes(raw ?? "") ? (raw as SchoolZone) : null;
  // « none » : la famille a dit non merci ; null : pas encore choisi.
  const choice = zone ?? (raw === "none" ? "none" : null);
  if (!zone) return res.json({ zone: choice, holidays: [] });
  const today = parisDay();
  const from = typeof req.query.from === "string" && DAY.test(req.query.from) ? req.query.from : addDays(today, -60);
  const to = typeof req.query.to === "string" && DAY.test(req.query.to) ? req.query.to : addDays(today, 400);
  const holidays = holidaysBetween(await allHolidays(), zone, from, to).map(({ name, start, end }) => ({ name, start, end }));
  res.json({ zone, holidays });
});

schoolHolidaysRouter.put("/zone", async (req, res) => {
  if (req.familyRole === "child") return res.status(403).json({ error: "Demande à un parent de choisir la zone." });
  const parsed = z.object({ zone: z.enum(["A", "B", "C", "none"]) }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Choisis la zone A, B ou C." });
  await prisma.user.update({ where: { id: req.familyId! }, data: { schoolZone: parsed.data.zone } });
  res.json({ zone: parsed.data.zone });
});
