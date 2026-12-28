import { Router } from "express";
import { applyHolidayMode, familyHolidayWeekdays } from "../lib/schoolHolidays";
import { applyWorkWeeks, familyWorkWeeks, parseChanges } from "../lib/workWeeks";
import { z } from "zod";
import { prisma } from "../db";
import { requireAuth } from "../middleware/auth";
import { dateForWeekday } from "../lib/dates";
import { addDays as addDayKey, mondayOf, parisDay, weekdayOf } from "../lib/cervelle/days";
import { Constraints, getProposals, SchedulableTask, Weekday } from "../lib/scheduling";
import { syncTaskToCalendar, unsyncTaskFromCalendar } from "../services/calendarSync";
import type { Task } from "@prisma/client";
import { familyMemberIds } from "../lib/familyMembers";
import { patchSchema, realDay } from "../lib/validation";
import { isMondayKey } from "../lib/stars";
import { MAX_APPOINTMENT_MINUTES, MAX_TASK_MINUTES, isWholeDays, onDays, touchingDays, wholeDays } from "../lib/multiDay";
import { isReminderCode, legacyFromReminders, MAX_REMINDERS, normalizeReminders, remindersFromLegacy } from "../lib/taskReminders";

export const tasksRouter = Router();
tasksRouter.use(requireAuth);

type TaskWithMembers = Task & { members: { memberId: string }[] };

function serializeTask(task: TaskWithMembers) {
  return {
    id: task.id,
    title: task.title,
    category: task.category,
    weekday: task.weekday,
    date: task.date.toISOString(),
    time: task.time,
    duration: task.duration,
    priority: task.priority,
    deadlineWeekday: task.deadlineWeekday,
    recurring: task.recurring,
    reminder: task.reminder,
    flexible: task.flexible,
    synced: task.synced,
    notes: task.notes,
    memberIds: task.members.map((m) => m.memberId),
    externalProvider: task.externalProvider,
    seriesId: task.seriesId,
    stars: task.stars,
    inDigest: task.inDigest,
    appointmentDate: task.appointmentDate,
    isEvent: task.isEvent,
    allDay: task.allDay,
    location: task.location,
    remind: task.remind,
    reminders: task.reminders,
    holidayMode: task.holidayMode,
    holidayTime: task.holidayTime,
  };
}

const include = { members: { select: { memberId: true } } } as const;

tasksRouter.get("/", async (req, res) => {
  const tasks = await prisma.task.findMany({ where: { userId: req.userId }, include, orderBy: [{ weekday: "asc" }, { time: "asc" }] });
  res.json({ tasks: tasks.map(serializeTask) });
});

const taskSchema = z.object({
  title: z.string().min(1),
  category: z.enum(["École", "Travail", "Maison", "Santé", "Loisirs", "Sport"]),
  weekday: z.number().int().min(0).max(6),
  time: z.string().regex(/^\d{2}:\d{2}$/),
  duration: z.number().int().min(5, "La fin doit être au moins 5 min après le début.").max(MAX_APPOINTMENT_MINUTES, "Un rendez-vous dure au plus 62 jours. Choisis une fin plus proche.").default(30),
  priority: z.enum(["high", "medium", "low"]).default("medium"),
  deadlineWeekday: z.number().int().min(0).max(6).nullable().optional(),
  recurring: z.boolean().default(false),
  reminder: z.boolean().default(false),
  flexible: z.boolean().default(false),
  synced: z.boolean().default(false),
  notes: z.string().default(""),
  memberIds: z.array(z.string()).default([]),
  stars: z.number().int().min(0).max(5).default(1),
  inDigest: z.boolean().default(true),
  // Généré par l'appli (elle doit pouvoir créer une série hors connexion).
  seriesId: z.string().min(8).max(40).regex(/^[A-Za-z0-9_-]+$/).nullable().optional(),
  // Rendez-vous : date précise ; le jour de la semaine en est déduit.
  appointmentDate: realDay
    .nullable()
    .optional(),
  // Événement : rendez-vous qui ne se coche pas ; allDay : sans heure, un ou plusieurs jours entiers.
  isEvent: z.boolean().default(false),
  allDay: z.boolean().default(false),
  location: z.string().max(200).default(""),
  remind: z.enum(["hour", "eve"]).nullable().optional(),
  reminders: z
    .array(z.string().refine(isReminderCode, "Ce rappel n'est pas valable."))
    .max(MAX_REMINDERS, `${MAX_REMINDERS} rappels au plus par tâche.`)
    .optional(),
  // Vacances scolaires : voir Task.holidayMode (prisma/schema.prisma).
  holidayMode: z.enum(["auto", "keep", "off", "shift"]).optional(),
  holidayTime: z.string().regex(/^\d{2}:\d{2}$/, "Choisis une heure valide pour les vacances.").nullable().optional(),
});

/** Seul un rendez-vous peut durer plusieurs jours. */
const TOO_LONG = { error: "Une tâche dure au plus 16 h. Pour plusieurs jours, crée un rendez-vous." };
const tooLong = (isAppointment: boolean, duration: number) => !isAppointment && duration > MAX_TASK_MINUTES;

type TaskInput = Partial<z.infer<typeof taskSchema>>;

/**
 * Rappels à enregistrer et anciens champs qui vont avec. `undefined` quand la
 * requête ne parle pas de rappel (modification d'autre chose).
 */
function reminderFields(d: TaskInput, isAppointment: boolean) {
  let reminders: string[];
  if (d.reminders !== undefined) reminders = normalizeReminders(d.reminders);
  else if (d.reminder !== undefined || d.remind !== undefined) reminders = remindersFromLegacy(d, isAppointment);
  else return undefined;
  return { reminders, ...legacyFromReminders(reminders, isAppointment) };
}

/**
 * Événement et journée entière, toujours d'accord avec l'heure et la durée. Une
 * appli pas encore à jour qui change l'heure d'une journée entière en refait un
 * événement avec une heure. Une tâche de la semaine type n'est jamais un événement.
 */
function eventFields(d: TaskInput, isAppointment: boolean, existing?: Task) {
  if (!isAppointment) return { isEvent: false, allDay: false };
  const time = d.time ?? existing?.time ?? "00:00";
  const duration = d.duration ?? existing?.duration ?? 0;
  const isEvent = d.isEvent ?? existing?.isEvent ?? false;
  if (d.allDay) return { isEvent, allDay: true, time: "00:00", duration: wholeDays(duration) };
  return { isEvent, allDay: d.allDay === undefined && !!existing?.allDay && isWholeDays(time, duration) };
}

/** Jour de la semaine (0 = lundi) et date stockée d'un rendez-vous. */
function appointmentFields(day: string) {
  return { weekday: weekdayOf(day), date: new Date(`${day}T12:00:00Z`), recurring: false, flexible: false };
}

async function loadOwnedTask(userId: string, id: string) {
  return prisma.task.findFirst({ where: { id, userId }, include });
}

/** Un enfant ne modifie ou supprime que les tâches qui le concernent. */
function childCannotEdit(req: import("express").Request, task: TaskWithMembers): boolean {
  return req.familyRole === "child" && !task.members.some((m) => m.memberId === req.childMemberId);
}
const CHILD_EDIT_ERROR = { error: "Tu peux modifier seulement les tâches où tu es indiqué. Demande à un parent.", code: "child_forbidden" };

async function applyCalendarSideEffects(task: Task) {
  if (task.synced) {
    const { externalEventId, externalProvider } = await syncTaskToCalendar(task);
    if (externalEventId) {
      return prisma.task.update({ where: { id: task.id }, data: { externalEventId, externalProvider }, include });
    }
  } else if (task.externalEventId) {
    await unsyncTaskFromCalendar(task);
    return prisma.task.update({ where: { id: task.id }, data: { externalEventId: null, externalProvider: null }, include });
  }
  return prisma.task.findUniqueOrThrow({ where: { id: task.id }, include });
}

tasksRouter.post("/", async (req, res) => {
  const parsed = taskSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message });
  const d = parsed.data;
  if (tooLong(!!d.appointmentDate, d.duration)) return res.status(400).json(TOO_LONG);
  const members = await familyMemberIds(req.userId!, d.memberIds);

  const task = await prisma.task.create({
    data: {
      userId: req.userId!,
      title: d.title,
      category: d.category,
      weekday: d.weekday,
      date: dateForWeekday(d.weekday as Weekday),
      time: d.time,
      duration: d.duration,
      priority: d.priority,
      deadlineWeekday: d.deadlineWeekday ?? null,
      recurring: d.recurring,
      flexible: d.flexible,
      synced: d.synced,
      notes: d.notes,
      seriesId: d.seriesId ?? null,
      stars: d.appointmentDate && d.isEvent ? 0 : d.stars,
      inDigest: d.inDigest,
      location: d.location,
      holidayMode: d.holidayMode ?? "auto",
      holidayTime: d.holidayTime ?? null,
      ...(reminderFields(d, !!d.appointmentDate) ?? { reminders: [], reminder: false, remind: null }),
      appointmentDate: d.appointmentDate ?? null,
      ...eventFields(d, !!d.appointmentDate),
      ...(d.appointmentDate ? appointmentFields(d.appointmentDate) : {}),
      members: { create: members.map((memberId) => ({ memberId })) },
    },
    include,
  });

  let final = task;
  try {
    final = (await applyCalendarSideEffects(task)) as TaskWithMembers;
  } catch (e) {
    console.error("Calendar sync failed on create:", e);
  }
  res.status(201).json({ task: serializeTask(final) });
});

tasksRouter.patch("/:id", async (req, res) => {
  const parsed = patchSchema(taskSchema).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message });
  const existing = await loadOwnedTask(req.userId!, req.params.id);
  if (!existing) return res.status(404).json({ error: "Introuvable : ça a peut-être été supprimé entre-temps. Actualise l'écran." });
  if (childCannotEdit(req, existing)) return res.status(403).json(CHILD_EDIT_ERROR);
  const d = parsed.data;

  const { memberIds, reminders: _r, reminder: _a, remind: _b, ...rest } = d;
  const isAppointment = d.appointmentDate !== undefined ? !!d.appointmentDate : !!existing.appointmentDate;
  if (tooLong(isAppointment, d.duration ?? existing.duration)) return res.status(400).json(TOO_LONG);
  // Un rendez-vous dont on ne change que le jour de la semaine : sa date suit,
  // dans la même semaine.
  const day =
    d.appointmentDate === undefined && existing.appointmentDate && d.weekday !== undefined
      ? addDayKey(mondayOf(existing.appointmentDate), d.weekday)
      : d.appointmentDate;
  const members = memberIds ? await familyMemberIds(req.userId!, memberIds) : null;
  const task = await prisma.task.update({
    where: { id: existing.id },
    data: {
      ...rest,
      ...eventFields(d, isAppointment, existing),
      ...(day ? { appointmentDate: day } : {}),
      ...(reminderFields(d, isAppointment) ?? {}),
      date: d.weekday !== undefined ? dateForWeekday(d.weekday as Weekday) : undefined,
      ...(day ? appointmentFields(day) : {}),
      ...(members ? { members: { deleteMany: {}, create: members.map((memberId) => ({ memberId })) } } : {}),
    },
    include,
  });

  let final = task;
  try {
    final = (await applyCalendarSideEffects(task)) as TaskWithMembers;
  } catch (e) {
    console.error("Calendar sync failed on update:", e);
  }
  res.json({ task: serializeTask(final) });
});

// « Fait » : une tâche cochée un jour donné. GET renvoie les coches d'une
// semaine (lundi « AAAA-MM-JJ ») ; PUT et DELETE cochent / décochent un jour.
const dayKey = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((d) => {
  const t = new Date(`${d}T12:00:00Z`);
  return !Number.isNaN(t.getTime()) && t.toISOString().slice(0, 10) === d;
}, "Jour invalide");

function addDays(day: string, n: number): string {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

tasksRouter.get("/done", async (req, res) => {
  const week = typeof req.query.week === "string" ? req.query.week : "";
  if (!isMondayKey(week)) return res.status(400).json({ error: "Cette semaine n'est pas valable." });
  const rows = await prisma.taskDone.findMany({
    where: { task: { userId: req.userId! }, day: { gte: week, lte: addDays(week, 6) } },
    select: { taskId: true, day: true },
  });
  res.json({ done: rows });
});

tasksRouter.put("/:id/done", async (req, res) => {
  const parsed = z.object({ day: dayKey }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Ce jour n'est pas valable. Choisis-en un autre." });
  const task = await loadOwnedTask(req.userId!, req.params.id);
  if (!task) return res.status(404).json({ error: "Introuvable : ça a peut-être été supprimé entre-temps. Actualise l'écran." });
  if (task.isEvent) return res.status(400).json({ error: "Un événement ne se coche pas." });
  // École et Travail sont des créneaux, pas des tâches à cocher.
  if (task.category === "École" || task.category === "Travail") return res.status(400).json({ error: "Les tâches École et Travail ne se cochent pas." });
  await prisma.taskDone.upsert({
    where: { taskId_day: { taskId: task.id, day: parsed.data.day } },
    create: { taskId: task.id, day: parsed.data.day },
    update: {},
  });
  res.status(204).end();
});

tasksRouter.delete("/:id/done", async (req, res) => {
  const parsed = dayKey.safeParse(req.query.day);
  if (!parsed.success) return res.status(400).json({ error: "Ce jour n'est pas valable. Choisis-en un autre." });
  const task = await loadOwnedTask(req.userId!, req.params.id);
  if (!task) return res.status(404).json({ error: "Introuvable : ça a peut-être été supprimé entre-temps. Actualise l'écran." });
  await prisma.taskDone.deleteMany({ where: { taskId: task.id, day: parsed.data } });
  res.status(204).end();
});

tasksRouter.delete("/:id", async (req, res) => {
  const existing = await loadOwnedTask(req.userId!, req.params.id);
  if (!existing) return res.status(404).json({ error: "Introuvable : ça a peut-être été supprimé entre-temps. Actualise l'écran." });
  if (childCannotEdit(req, existing)) return res.status(403).json(CHILD_EDIT_ERROR);
  try {
    await unsyncTaskFromCalendar(existing);
  } catch (e) {
    console.error("Calendar unsync failed on delete:", e);
  }
  await prisma.task.delete({ where: { id: existing.id } });
  res.status(204).end();
});

const autoSlotSchema = z.object({
  priority: z.enum(["high", "medium", "low"]).default("medium"),
  deadlineWeekday: z.number().int().min(0).max(6).nullable().optional(),
  memberIds: z.array(z.string()).default([]),
  duration: z.number().int().min(1).max(24 * 60).optional(),
});

/** Tâches de la semaine en cours, heures de travail de la semaine et mode vacances appliqués (une tâche suspendue ne bloque pas de créneau). Les rendez-vous d'une autre semaine (heure de Paris) et les journées entières (un anniversaire) ne gênent pas. */
async function weekTasks(familyId: string) {
  const week = mondayOf(parisDay());
  const sunday = addDayKey(week, 6);
  const [rows, owner, workWeeks] = await Promise.all([
    prisma.task.findMany({ where: { userId: familyId, allDay: false, ...touchingDays(week, sunday) }, include }),
    prisma.user.findUnique({ where: { id: familyId }, select: { schoolZone: true } }),
    familyWorkWeeks(familyId, week),
  ]);
  return applyHolidayMode(applyWorkWeeks(onDays(rows, week, sunday), workWeeks), await familyHolidayWeekdays(owner?.schoolZone, week));
}

/** Plages de la famille + horaires de travail du compte qui demande. */
async function schedulingConstraints(familyId: string, accountId: string): Promise<Constraints | null> {
  const [family, account, workWeek] = await Promise.all([
    prisma.constraints.findUnique({ where: { userId: familyId } }),
    prisma.user.findUnique({ where: { id: accountId }, select: { workDays: true, workStart: true, workEnd: true } }),
    prisma.workWeek.findUnique({ where: { accountId_week: { accountId, week: mondayOf(parisDay()) } } }),
  ]);
  if (!family) return null;
  return { ...family, work: account ? { days: account.workDays, start: account.workStart, end: account.workEnd, changes: parseChanges(workWeek?.changes) } : null };
}

// Called when a task is created with no day picked: reuses the same scoring
// engine as "Replanifier ma semaine" to pick the single best slot up front,
// against a draft task that doesn't exist in the DB yet.
tasksRouter.post("/auto-slot", async (req, res) => {
  const parsed = autoSlotSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message });
  const d = parsed.data;

  const [tasks, constraints] = await Promise.all([
    weekTasks(req.userId!),
    schedulingConstraints(req.userId!, req.accountId ?? req.userId!),
  ]);
  if (!constraints) return res.status(400).json({ error: "Tes horaires ne sont pas encore réglés : ouvre Profil → Mes horaires." });

  const schedulable: SchedulableTask[] = tasks.map((t) => ({
    id: t.id,
    weekday: t.weekday as Weekday,
    time: t.time,
    priority: t.priority as SchedulableTask["priority"],
    deadlineWeekday: (t.deadlineWeekday ?? null) as Weekday | null,
    memberIds: t.members.map((m) => m.memberId),
    duration: t.duration,
  }));

  const draft: SchedulableTask = {
    id: "__draft__",
    weekday: 0,
    time: "09:00",
    priority: d.priority,
    deadlineWeekday: (d.deadlineWeekday ?? null) as Weekday | null,
    memberIds: d.memberIds,
    duration: d.duration,
  };

  const [best] = getProposals(draft, schedulable, constraints, 1);
  if (!best) return res.status(422).json({ error: "Aucun créneau disponible cette semaine." });
  res.json({ weekday: best.weekday, time: best.time, reasons: best.reasons });
});

// "Replanifier ma semaine" — top-3 scored slot proposals for every flexible task.
tasksRouter.get("/replan/proposals", async (req, res) => {
  const [tasks, constraints] = await Promise.all([
    weekTasks(req.userId!),
    schedulingConstraints(req.userId!, req.accountId ?? req.userId!),
  ]);
  if (!constraints) return res.status(400).json({ error: "Tes horaires ne sont pas encore réglés : ouvre Profil → Mes horaires." });

  const schedulable: SchedulableTask[] = tasks.map((t) => ({
    id: t.id,
    weekday: t.weekday as Weekday,
    time: t.time,
    priority: t.priority as SchedulableTask["priority"],
    deadlineWeekday: (t.deadlineWeekday ?? null) as Weekday | null,
    memberIds: t.members.map((m) => m.memberId),
    duration: t.duration,
  }));

  // Une tâche déjà cochée « faite » cette semaine (heure de Paris) n'est plus à replanifier.
  const monday = mondayOf(parisDay());
  const done = await prisma.taskDone.findMany({
    where: { task: { userId: req.userId! }, day: { gte: monday, lte: addDayKey(monday, 6) } },
    select: { taskId: true },
  });
  const doneIds = new Set(done.map((d) => d.taskId));
  const flexible = tasks.filter((t) => t.flexible && !doneIds.has(t.id));
  const proposals = flexible.map((t) => {
    const schedulableTask = schedulable.find((s) => s.id === t.id)!;
    // Plusieurs heures par jour, pour laisser le choix.
    const candidates = getProposals(schedulableTask, schedulable, constraints, 6, 2);
    return { taskId: t.id, title: t.title, currentWeekday: t.weekday, currentTime: t.time, candidates };
  });

  res.json({ proposals: proposals.filter((p) => p.candidates.length > 0) });
});
