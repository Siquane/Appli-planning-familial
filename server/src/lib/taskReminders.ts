// Rappels d'une tâche : plusieurs moments au choix, enregistrés avec la tâche
// (toute la famille). Chaque moment est un code :
// - « m<N> » : N minutes avant le début (« m10 », « m90 », « m2880 » = 2 jours) ;
// - « eve » : la veille à 20 h ;
// - « morning » : le matin même à 8 h.
// Les anciens champs « reminder » (tâche : 10 min avant) et « remind »
// (rendez-vous : « hour » ou « eve ») restent tenus à jour pour les applis
// pas encore mises à jour.

export const MAX_REMINDERS = 5;
/** 30 jours : au-delà, un rappel n'a plus de sens. */
export const MAX_REMINDER_MINUTES = 30 * 24 * 60;

const CODE = /^(m(\d{1,5})|eve|morning)$/;

export function isReminderCode(code: string): boolean {
  const m = CODE.exec(code);
  if (!m) return false;
  if (m[2] === undefined) return true;
  const n = Number(m[2]);
  return n >= 1 && n <= MAX_REMINDER_MINUTES;
}

/** Sans doublons, dans un ordre stable : la veille, puis du plus long délai au plus court, puis le matin même. */
export function normalizeReminders(codes: string[]): string[] {
  const unique = [...new Set(codes)];
  const rank = (c: string) => (c === "eve" ? Number.MAX_SAFE_INTEGER - 1 : c === "morning" ? -1 : Number(c.slice(1)));
  return unique.sort((a, b) => rank(b) - rank(a));
}

/** Rappels déduits des anciens champs (appli pas encore mise à jour). */
export function remindersFromLegacy(input: { reminder?: boolean; remind?: "hour" | "eve" | null }, isAppointment: boolean): string[] {
  if (isAppointment) return input.remind === "hour" ? ["m60"] : input.remind === "eve" ? ["eve"] : [];
  return input.reminder ? ["m10"] : [];
}

/** Anciens champs déduits des rappels. */
export function legacyFromReminders(reminders: string[], isAppointment: boolean): { reminder: boolean; remind: "hour" | "eve" | null } {
  return {
    reminder: reminders.length > 0,
    remind: !isAppointment ? null : reminders.includes("eve") ? "eve" : reminders.length > 0 ? "hour" : null,
  };
}
