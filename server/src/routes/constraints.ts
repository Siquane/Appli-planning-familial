import { Router } from "express";
import { z } from "zod";
import { prisma } from "../db";
import { requireAuth } from "../middleware/auth";
import { addDays, mondayOf, parisDay } from "../lib/cervelle/days";
import { recordChange } from "../lib/familyAlerts";
import { isMondayKey } from "../lib/stars";
import { parseChanges } from "../lib/workWeeks";

export const constraintsRouter = Router();
constraintsRouter.use(requireAuth);

// Plages de la famille (sommeil, déjeuner, ne pas déranger) + horaires de
// travail du compte connecté (propres à chacun).
const workSelect = { workDays: true, workStart: true, workEnd: true } as const;
const workOf = (u: { workDays: number[]; workStart: string; workEnd: string } | null) => ({
  days: u?.workDays ?? [],
  start: u?.workStart ?? "09:00",
  end: u?.workEnd ?? "17:30",
});

constraintsRouter.get("/", async (req, res) => {
  const [constraints, account] = await Promise.all([
    prisma.constraints.upsert({
      where: { userId: req.userId! },
      update: {},
      create: { userId: req.userId! },
    }),
    prisma.user.findUnique({ where: { id: req.accountId ?? req.userId! }, select: workSelect }),
  ]);
  res.json({ constraints: { ...constraints, work: workOf(account) } });
});

const timeRe = /^\d{2}:\d{2}$/;
const patchSchema = z.object({
  sleepStart: z.string().regex(timeRe).optional(),
  sleepEnd: z.string().regex(timeRe).optional(),
  lunchStart: z.string().regex(timeRe).optional(),
  lunchEnd: z.string().regex(timeRe).optional(),
  dndStart: z.string().regex(timeRe).optional(),
  dndEnd: z.string().regex(timeRe).optional(),
  workDays: z.array(z.number().int().min(0).max(6)).max(7).optional(),
  workStart: z.string().regex(timeRe).optional(),
  workEnd: z.string().regex(timeRe).optional(),
});

constraintsRouter.patch("/", async (req, res) => {
  const parsed = patchSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message });
  const { workDays, workStart, workEnd, ...family } = parsed.data;
  const [constraints, account] = await Promise.all([
    prisma.constraints.upsert({
      where: { userId: req.userId! },
      update: family,
      create: { userId: req.userId!, ...family },
    }),
    prisma.user.update({
      where: { id: req.accountId ?? req.userId! },
      data: { workDays: workDays ? [...new Set(workDays)].sort((a, b) => a - b) : undefined, workStart, workEnd },
      select: workSelect,
    }),
  ]);
  res.json({ constraints: { ...constraints, work: workOf(account) } });
});

// Heures de travail différentes pour une seule semaine. Chacun règle les
// siennes ; la famille les reçoit quand elles changent une tâche du planning.
const PAST_WEEKS = 26;

constraintsRouter.get("/weeks", async (req, res) => {
  const me = req.accountId ?? req.userId!;
  const rows = await prisma.workWeek.findMany({
    where: {
      week: { gte: addDays(mondayOf(parisDay()), -7 * PAST_WEEKS) },
      account: { OR: [{ id: req.userId! }, { familyOwnerId: req.userId! }] },
    },
    orderBy: { week: "asc" },
  });
  res.json({
    weeks: rows
      .filter((r) => r.accountId === me || r.taskIds.length > 0)
      .map((r) => ({ week: r.week, changes: parseChanges(r.changes), taskIds: r.taskIds, mine: r.accountId === me })),
  });
});

const clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Choisis une heure valide.");
const weekSchema = z.object({
  changes: z
    .array(
      z
        .object({ day: z.number().int().min(0).max(6), start: clock.nullable(), end: clock.nullable() })
        .refine((c) => (c.start === null) === (c.end === null), "Choisis l'heure de début et l'heure de fin.")
        .refine((c) => c.start === null || c.start !== c.end, "L'heure de fin doit être différente de l'heure de début.")
    )
    .min(1, "Change au moins un jour.")
    .max(7)
    .refine((list) => new Set(list.map((c) => c.day)).size === list.length, "Un jour est en double."),
  taskIds: z.array(z.string()).max(100).default([]),
});
const BAD_WEEK = { error: "Cette semaine n'est pas valable. Choisis-en une autre." };

constraintsRouter.put("/weeks/:week", async (req, res) => {
  const week = req.params.week;
  if (!isMondayKey(week)) return res.status(400).json(BAD_WEEK);
  const parsed = weekSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message });
  const accountId = req.accountId ?? req.userId!;
  const tasks = await prisma.task.findMany({
    where: { id: { in: parsed.data.taskIds }, userId: req.userId!, category: "Travail", appointmentDate: null },
    select: { id: true },
  });
  const data = { changes: [...parsed.data.changes].sort((a, b) => a.day - b.day), taskIds: tasks.map((t) => t.id) };
  await prisma.workWeek.upsert({
    where: { accountId_week: { accountId, week } },
    create: { accountId, week, ...data },
    update: data,
  });
  if (data.taskIds.length) recordChange(req.userId!, accountId, "planning");
  res.json({ week: { week, ...data, mine: true } });
});

constraintsRouter.delete("/weeks/:week", async (req, res) => {
  if (!isMondayKey(req.params.week)) return res.status(400).json(BAD_WEEK);
  const accountId = req.accountId ?? req.userId!;
  const where = { accountId, week: req.params.week };
  const existing = await prisma.workWeek.findFirst({ where, select: { taskIds: true } });
  await prisma.workWeek.deleteMany({ where });
  if (existing?.taskIds.length) recordChange(req.userId!, accountId, "planning");
  res.status(204).end();
});
