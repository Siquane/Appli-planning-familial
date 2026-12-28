import { addDays, weekdayOf } from "./cervelle/days";

// Rendez-vous sur plusieurs jours : la durée (en minutes) va jusqu'à l'heure de
// fin, même des jours plus tard. Pour l'afficher ou éviter ses heures, on le
// découpe en une part par jour. Même calcul dans l'appli (mobile/src/lib/appointments.ts).

const DAY = 24 * 60;

/** Un rendez-vous dure au plus 62 jours (les vacances d'été). */
export const MAX_APPOINTMENT_DAYS = 62;
export const MAX_APPOINTMENT_MINUTES = MAX_APPOINTMENT_DAYS * DAY;
/** Une tâche de la semaine type dure au plus 16 h. */
export const MAX_TASK_MINUTES = 960;

/** Une journée entière : de minuit à minuit, un ou plusieurs jours. */
export const isWholeDays = (time: string, duration: number) => time === "00:00" && duration > 0 && duration % DAY === 0;
/** Arrondi au jour entier du dessus. */
export const wholeDays = (duration: number) => Math.max(1, Math.ceil(duration / DAY)) * DAY;

/** Place du jour dans le rendez-vous : « jour 2 sur 3 » = { index: 1, count: 3 }. */
export interface DaySpan {
  index: number;
  count: number;
}

type Dated = { appointmentDate: string | null; weekday: number; time: string; duration: number };

export function splitDays<T extends Dated>(task: T): (T & { span?: DaySpan })[] {
  if (!task.appointmentDate) return [task];
  const [h, m] = task.time.split(":").map(Number);
  const start = h * 60 + m;
  const end = start + task.duration;
  const count = Math.ceil(end / DAY);
  if (count <= 1) return [task];
  return Array.from({ length: count }, (_, index) => {
    const day = addDays(task.appointmentDate!, index);
    const from = index === 0 ? start : 0;
    return {
      ...task,
      appointmentDate: day,
      weekday: weekdayOf(day),
      time: index === 0 ? task.time : "00:00",
      duration: Math.min(DAY, end - index * DAY) - from,
      span: { index, count },
    };
  });
}

/** Filtre Prisma : la semaine type et les rendez-vous qui peuvent toucher ces jours. */
export function touchingDays(first: string, last: string) {
  return { OR: [{ appointmentDate: null }, { appointmentDate: { gte: addDays(first, -MAX_APPOINTMENT_DAYS), lte: last } }] };
}

/** La semaine type et, pour chaque rendez-vous, seulement ses parts entre ces deux jours. */
export function onDays<T extends Dated>(tasks: T[], first: string, last: string): (T & { span?: DaySpan })[] {
  return tasks.flatMap((t) => splitDays(t)).filter((t) => !t.appointmentDate || (t.appointmentDate >= first && t.appointmentDate <= last));
}
