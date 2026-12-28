import { addDays } from "./appointments";
import { WEEKDAYS_FULL } from "./weekdays";

// Page de la semaine d'un enfant (Cervelle) et réponses du parent.

/** Même liste que PRIDE_EMOJIS côté serveur (et une image 3D pour chacun dans Cervelle). */
export const PRIDE_EMOJIS = [
  { emoji: "💛", label: "Un cœur" },
  { emoji: "👏", label: "Bravo" },
  { emoji: "🤩", label: "Waouh" },
  { emoji: "💪", label: "Quel courage" },
  { emoji: "🎉", label: "On fête ça" },
];
export const PRIDE_REPLY_MAX = 300;

export type PrideReply = { id: string; day: string; name: string; emoji: string; text: string; mine: boolean; seen: boolean };
/** Ce à quoi on répond : une fierté, ou « j'ai appris… ». */
export type ReplyKind = "proud" | "learned";
export type PrideReplies = { replies?: PrideReply[]; journalReplies?: PrideReply[] };
export type ReplyDraft = { emoji: string; text: string };

/** Toucher un émoji l'envoie ; toucher celui qui est déjà choisi le retire. */
export const toggleEmoji = (current: ReplyDraft, emoji: string): ReplyDraft => ({ ...current, emoji: current.emoji === emoji ? "" : emoji });

export const repliesFor = (replies: PrideReply[] | undefined, day: string) => {
  const list = (replies ?? []).filter((r) => r.day === day);
  return { mine: list.find((r) => r.mine) ?? null, others: list.filter((r) => !r.mine) };
};

/** Les sept jours de la semaine (lundi d'abord), et ceux où l'enfant a travaillé. */
export const weekDots = (monday: string, days: string[] = []) =>
  WEEKDAYS_FULL.map((name, i) => ({ name, on: days.includes(addDays(monday, i)) }));
