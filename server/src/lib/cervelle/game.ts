import { addDays, daysBetween } from "./days";

// The game side of Cervelle: coins, xp (the mascot grows), streak of study
// days, daily missions with a chest, and a small shop of accessories.

export const COINS_PER_RIGHT_ANSWER = 2;
export const XP_PER_RIGHT_ANSWER = 10;
export const XP_PER_ANSWER = 2;
export const COINS_PER_SESSION = 5;
export const COINS_SHEETS_READ = 3;
/** Effort bonus: doing better than last time on a course, or going over one's mistakes. Never for a mark alone. */
export const COINS_PROGRESS = 10;
export const CHEST_COINS = 20;

const LEVELS = [
  { xp: 0, name: "Graine d'idée" },
  { xp: 100, name: "Neurone curieux" },
  { xp: 300, name: "Petite cervelle" },
  { xp: 600, name: "Cervelle futée" },
  { xp: 1000, name: "Cervelle maligne" },
  { xp: 1500, name: "Tête bien faite" },
  { xp: 2200, name: "Esprit vif" },
  { xp: 3000, name: "Génie en herbe" },
  { xp: 4000, name: "Grand esprit" },
  { xp: 5500, name: "Cervelle de légende" },
];

/** Name of level `n` (1 … 10), e.g. 3 → « Petite cervelle ». */
export function levelName(n: number): string {
  return LEVELS[Math.max(1, Math.min(LEVELS.length, n)) - 1].name;
}

export function levelOf(xp: number) {
  let i = 0;
  while (i + 1 < LEVELS.length && xp >= LEVELS[i + 1].xp) i++;
  const next = LEVELS[i + 1];
  return {
    level: i + 1,
    name: LEVELS[i].name,
    xp,
    levelXp: LEVELS[i].xp,
    nextLevelXp: next?.xp ?? null,
  };
}

/** New streak after studying on `today` (without streak freezes). */
export function nextStreak(lastStudyDay: string | null, streak: number, today: string): number {
  return studyDay({ lastStudyDay, streak, freezes: 0 }, today).streak;
}

/**
 * The streak as it reads today: broken if the child skipped more days than they
 * have freezes. Holiday days (`sheltered`, see ./holidays) are not skipped days.
 */
export function currentStreak(lastStudyDay: string | null, streak: number, today: string, freezes = 0, sheltered: string[] = []): number {
  if (!lastStudyDay) return 0;
  return between(lastStudyDay, today, sheltered).length <= freezes ? streak : 0;
}

// ─── Gels de série ───────────────────────────────────────────────────────
// A freeze keeps the streak when the child misses a day: no punishment for a
// day off. Earned by working (one every FREEZE_EVERY study days of the
// streak), at most FREEZE_MAX in reserve. Used by itself, one per missed day.

export const FREEZE_MAX = 2;
export const FREEZE_EVERY = 7;
/** Days a freeze saved, kept for the week dots and the parent. */
const FROZEN_KEEP = 30;

/**
 * Days skipped between the last study day and today (neither counted). A
 * holiday day (`sheltered`) is not a skipped day: the streak is safe then.
 */
function between(lastStudyDay: string, today: string, sheltered: string[] = []): string[] {
  const out: string[] = [];
  const off = new Set(sheltered);
  const gap = Math.max(0, daysBetween(lastStudyDay, today) - 1);
  for (let i = 1; i <= gap; i++) {
    const d = addDays(lastStudyDay, i);
    if (!off.has(d)) out.push(d);
  }
  return out;
}

export interface StreakState {
  lastStudyDay: string | null;
  streak: number;
  freezes: number;
  frozenDays?: string[];
  /** Holiday days around today (./holidays): skipping them costs nothing. */
  sheltered?: string[];
}

/** What studying on `today` does to the streak and the freezes. */
export function studyDay(s: StreakState, today: string) {
  const frozenDays = s.frozenDays ?? [];
  let streak = 1;
  let freezes = s.freezes;
  let used: string[] = [];
  if (s.lastStudyDay) {
    const gap = daysBetween(s.lastStudyDay, today);
    if (gap <= 0) return { streak: Math.max(s.streak, 1), freezes, frozenDays, used: 0, earned: false };
    const missed = between(s.lastStudyDay, today, s.sheltered);
    if (missed.length === 0) streak = s.streak + 1;
    else if (s.streak > 0 && missed.length <= freezes) {
      streak = s.streak + 1;
      freezes -= missed.length;
      used = missed;
    }
  }
  const earned = streak % FREEZE_EVERY === 0 && freezes < FREEZE_MAX;
  if (earned) freezes += 1;
  return { streak, freezes, frozenDays: [...frozenDays, ...used].slice(-FROZEN_KEEP), used: used.length, earned };
}

/** The streak fields of a learner row. */
export function streakState(
  l: { lastStudyDay: string | null; streak: number; streakFreezes: number; frozenDays: string[] },
  sheltered: string[] = [],
): StreakState {
  return { lastStudyDay: l.lastStudyDay, streak: l.streak, freezes: l.streakFreezes, frozenDays: l.frozenDays, sheltered };
}

/** The freezes as the child sees them today: those a skipped day is already using are spent. */
export function freezeView(s: StreakState, today: string) {
  const current = currentStreak(s.lastStudyDay, s.streak, today, s.freezes, s.sheltered);
  const pending = s.lastStudyDay && current > 0 ? between(s.lastStudyDay, today, s.sheltered) : [];
  const left = s.freezes - pending.length;
  return {
    /** Freezes left in reserve. */
    count: left,
    max: FREEZE_MAX,
    /** Study days still needed to earn the next one, or null when the reserve is full. */
    nextIn: left >= FREEZE_MAX ? null : FREEZE_EVERY - (current % FREEZE_EVERY),
    /** Days a freeze is keeping right now: study today to keep the streak going. */
    guarding: pending.length,
    /** Recent days a freeze saved (Europe/Paris), oldest first. */
    days: [...(s.frozenDays ?? []), ...pending].slice(-FROZEN_KEEP),
  };
}

// The shop's catalogue moved to ./shop (more slots, seasons, badges).
export { SHOP, shopItem, equip, type Slot } from "./shop";

export interface DaySessions {
  mode: string;
  correct: number;
  total: number;
  seconds?: number;
}

// ─── Minuteur, tâches, habitudes ─────────────────────────────────────────

/** A timer session shorter than this earns nothing and doesn't keep the streak. */
export const FOCUS_MIN_SECONDS = 5 * 60;
/** Timer minutes rewarded per day, so leaving it running all day doesn't pay. */
export const FOCUS_DAILY_CAP_MINUTES = 180;
export const TODO_COINS = 2;
export const TODO_XP = 10;
/** Ticked tasks rewarded per day. */
export const TODO_DAILY_CAP = 8;
export const HABIT_COINS = 1;
export const HABIT_XP = 5;
export const CHALLENGE_COINS = 20;

/** Default timer for a level: shorter for the youngest. */
export function timerDefaults(level: string): { focus: number; pause: number } {
  return level === "primaire" ? { focus: 15, pause: 5 } : { focus: 25, pause: 5 };
}

/**
 * What a timer session earns: 1 coin per 5 minutes and 2 xp per minute,
 * counting only the minutes left under the daily cap.
 */
export function focusReward(seconds: number, minutesAlreadyToday: number) {
  if (seconds < FOCUS_MIN_SECONDS) return { coins: 0, xp: 0, minutes: 0 };
  const minutes = Math.floor(seconds / 60);
  const counted = Math.max(0, Math.min(minutes, FOCUS_DAILY_CAP_MINUTES - minutesAlreadyToday));
  return { coins: Math.floor(counted / 5), xp: counted * 2, minutes };
}

// ─── Missions du jour ────────────────────────────────────────────────────

export interface MissionContext {
  sessions: DaySessions[];
  answersToday: number;
  /** Timer minutes today. */
  focusMinutes: number;
  /** Habits ticked today, and habits planned today that existed before today. */
  habitsChecked: number;
  habitsPlanned: number;
  todosDoneToday: number;
  /** Tasks added today, and open tasks that existed before today. */
  todosAddedToday: number;
  todosOpen: number;
  journalToday: boolean;
  /** The child has a ready revision. */
  hasRevisions: boolean;
  focusTarget: number;
  /** Mode vacances : de petits défis facultatifs à la place des missions. */
  holiday?: boolean;
}

interface MissionDef {
  id: string;
  available: (c: MissionContext) => boolean;
  label: (c: MissionContext) => string;
  done: (c: MissionContext) => boolean;
  progress?: (c: MissionContext) => string;
}

const MISSIONS: MissionDef[] = [
  { id: "fiche", available: (c) => c.hasRevisions, label: () => "Lire une fiche de révision", done: (c) => c.sessions.some((s) => s.mode === "fiches") },
  {
    id: "quiz",
    available: (c) => c.hasRevisions,
    // Le travail compte, pas le score : un quiz fini suffit.
    label: () => "Finir un quiz",
    done: (c) => c.sessions.some((s) => s.mode !== "fiches" && s.mode !== "minuteur" && s.total > 0),
  },
  { id: "questions", available: (c) => c.hasRevisions, label: () => "Répondre à 15 questions", done: (c) => c.answersToday >= 15, progress: (c) => `${Math.min(c.answersToday, 15)}/15` },
  {
    id: "minuteur",
    available: () => true,
    label: (c) => `Travailler ${c.focusTarget} min avec le minuteur`,
    done: (c) => c.focusMinutes >= c.focusTarget,
    progress: (c) => `${Math.min(c.focusMinutes, c.focusTarget)}/${c.focusTarget} min`,
  },
  {
    id: "habitudes",
    available: (c) => c.habitsPlanned >= 2,
    label: () => "Cocher 2 habitudes",
    done: (c) => c.habitsChecked >= 2,
    progress: (c) => `${Math.min(c.habitsChecked, 2)}/2`,
  },
  { id: "tache", available: (c) => c.todosOpen > 0, label: () => "Finir une tâche de ta liste", done: (c) => c.todosDoneToday > 0 },
  { id: "planifier", available: () => true, label: () => "Ajouter un devoir à ta liste", done: (c) => c.todosAddedToday > 0 },
  { id: "journal", available: () => true, label: () => "Écrire dans ton journal", done: (c) => c.journalToday },
];

function hash(s: string): number {
  let h = 2166136261;
  for (const ch of s) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return h >>>= 0;
}

/**
 * Today's three missions. They change every day (`seed` = learner + day) and
 * barely during the day: habits and tasks only count if they existed before
 * today, so adding two habits can't swap in an easy mission.
 * A revision mission and the timer come first when they can, so the day
 * always has some real work in it.
 */
/** Vacances : timer minutes of the small challenge. */
export const HOLIDAY_FOCUS = 5;
/** Vacances : questions of the small challenge, on what the child already knows. */
export const HOLIDAY_QUESTIONS = 5;

/**
 * Pendant les vacances, trois petits défis facultatifs, courts, sur ce que
 * l'enfant sait déjà. Rien ne se perd si on ne les fait pas.
 */
const HOLIDAY_MISSIONS: MissionDef[] = [
  {
    id: "rejouer",
    available: (c) => c.hasRevisions,
    label: () => `Rejouer ${HOLIDAY_QUESTIONS} questions que tu connais`,
    done: (c) => c.answersToday >= HOLIDAY_QUESTIONS,
    progress: (c) => `${Math.min(c.answersToday, HOLIDAY_QUESTIONS)}/${HOLIDAY_QUESTIONS}`,
  },
  { id: "fiche", available: (c) => c.hasRevisions, label: () => "Relire une fiche avec Cervelle", done: (c) => c.sessions.some((s) => s.mode === "fiches") },
  {
    id: "minuteur",
    available: (c) => !c.hasRevisions,
    label: () => `Lire ou créer ${HOLIDAY_FOCUS} min avec le minuteur`,
    done: (c) => c.focusMinutes >= HOLIDAY_FOCUS,
    progress: (c) => `${Math.min(c.focusMinutes, HOLIDAY_FOCUS)}/${HOLIDAY_FOCUS} min`,
  },
  { id: "journal", available: () => true, label: () => "Raconter ta journée dans ton journal", done: (c) => c.journalToday },
];

export function missions(c: MissionContext, seed: string) {
  if (c.holiday) {
    const list = HOLIDAY_MISSIONS.filter((m) => m.available(c)).map((m) => ({
      id: m.id,
      label: m.label(c),
      done: m.done(c),
      progress: m.progress ? m.progress(c) : (null as string | null),
    }));
    return { list, done: list.filter((m) => m.done).length, total: list.length };
  }
  const pool = MISSIONS.filter((m) => m.available(c));
  // Avec au moins une leçon prête, le chemin du jour ne parle que de réviser :
  // lire une fiche, répondre à des questions, réussir un quiz (la récompense
  // va à ce qu'on apprend, pas à ce qu'on coche). Les autres missions servent
  // seulement tant qu'il n'y a pas encore de leçon.
  if (c.hasRevisions) {
    const list = ["fiche", "questions", "quiz"]
      .map((id) => MISSIONS.find((m) => m.id === id)!)
      .map((m) => ({ id: m.id, label: m.label(c), done: m.done(c), progress: m.progress ? m.progress(c) : (null as string | null) }));
    return { list, done: list.filter((m) => m.done).length, total: list.length };
  }
  const order = (m: MissionDef) => hash(`${seed}:${m.id}`);
  const revision = pool.filter((m) => ["fiche", "quiz", "questions"].includes(m.id)).sort((a, b) => order(a) - order(b))[0];
  const firsts = [revision, pool.find((m) => m.id === "minuteur")].filter((m): m is MissionDef => !!m);
  const rest = pool.filter((m) => !firsts.includes(m) && !["fiche", "quiz", "questions"].includes(m.id)).sort((a, b) => order(a) - order(b));
  const picked = [...firsts, ...rest].slice(0, 3);
  const list = picked.map((m) => ({ id: m.id, label: m.label(c), done: m.done(c), progress: m.progress ? m.progress(c) : (null as string | null) }));
  return { list, done: list.filter((m) => m.done).length, total: list.length };
}

// ─── Amis ────────────────────────────────────────────────────────────────

export const CHEERS = [
  { id: "bravo", emoji: "👏", label: "Bravo !" },
  { id: "courage", emoji: "💪", label: "Courage !" },
  { id: "on_revise", emoji: "📚", label: "On révise ?" },
  { id: "champion", emoji: "🏆", label: "Champion !" },
  { id: "pense", emoji: "💛", label: "Je pense à toi" },
  { id: "rattrape", emoji: "🚀", label: "Je vais te rattraper !" },
] as const;

export const cheerById = (id: string) => CHEERS.find((c) => c.id === id) ?? null;

/** Easy to read and type: no 0/O or 1/I. */
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export function makeFriendCode(random: (n: number) => number): string {
  let s = "";
  for (let i = 0; i < 6; i++) s += CODE_ALPHABET[random(CODE_ALPHABET.length)];
  return s;
}

/** Who wins a challenge, from each side's minutes: an id, "tie", or null if nobody worked. */
export function challengeWinner(fromId: string, fromMinutes: number, toId: string, toMinutes: number): string | null {
  if (fromMinutes === 0 && toMinutes === 0) return null;
  if (fromMinutes === toMinutes) return "tie";
  return fromMinutes > toMinutes ? fromId : toId;
}

// Boss de fin de chapitre : il arrive quand chaque notion d'une révision a été
// travaillée au moins une fois. 10 questions mélangées, chaque bonne réponse
// lui enlève un cœur ; une erreur ne fait pas perdre (la question revient). La
// première victoire sur une révision rapporte ceci.
export const BOSS_HEARTS = 10;
export const BOSS_COINS = 30;
export const BOSS_STARS = 5;

/** Le boss est là : la révision a des notions et chacune a déjà eu au moins une réponse. */
export function bossReady(leaves: { lastAnsweredAt: Date | null }[]): boolean {
  return leaves.length > 0 && leaves.every((n) => n.lastAnsweredAt !== null);
}
