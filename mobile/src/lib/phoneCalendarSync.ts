import * as Calendar from "expo-calendar";
import { Platform } from "react-native";
import { usePhoneCalendarStore } from "../state/phoneCalendarStore";
import { addDays, parseDay } from "./appointments";
import { allDayRange, diffEvents, fromPhoneAllDay, toPhoneAllDay, type CopiedEvent, type PhoneEvent } from "./phoneCalendar";

// Échanges avec le calendrier du téléphone. Passerelle n'écrit que dans son
// propre calendrier, « Passerelle » ; les autres sont seulement lus.

const CALENDAR_NAME = "Passerelle";
const CALENDAR_COLOR = "#45A0FF";

const PERMISSION_REFUSED = "Accès au calendrier refusé. Autorise-le dans les réglages du téléphone (Applications, Passerelle, Autorisations), puis réessaie.";

// Une opération à la fois : deux copies en même temps créeraient des doublons.
let queue: Promise<unknown> = Promise.resolve();
function inTurn<T>(job: () => Promise<T>): Promise<T> {
  const run = queue.then(job, job);
  queue = run.catch(() => {});
  return run;
}

/** Demande l'accès, puis retient que ce téléphone est relié (chaque téléphone a son propre calendrier). */
export async function connectPhoneCalendar(): Promise<{ ok: true } | { ok: false; reason: string }> {
  // Sans le suffixe « Async » : depuis SDK 58, les anciens noms, toujours
  // exportés par expo-calendar, échouent à chaque appel.
  const { status } = await Calendar.requestCalendarPermissions();
  if (status !== "granted") return { ok: false, reason: PERMISSION_REFUSED };
  await usePhoneCalendarStore.getState().save({ on: true });
  return { ok: true };
}

/** Le compte local « Passerelle » n'est créé que par l'appli : ces calendriers-là sont à nous. */
const isOurs = (c: Calendar.ExpoCalendar) => c.source?.type === "LOCAL" && c.source?.name === CALENDAR_NAME;

/** Arrête la synchronisation et retire le calendrier « Passerelle » du téléphone. */
export function disconnectPhoneCalendar(): Promise<void> {
  return inTurn(async () => {
    await usePhoneCalendarStore.getState().hydrate();
    const { on, calendarId, save } = usePhoneCalendarStore.getState();
    if (!on && !calendarId) return;
    await save({ on: false });
    // Accès retiré dans les réglages : on ne peut plus rien enlever, la copie sera reprise si on se reconnecte.
    if (!(await Calendar.getCalendarPermissions()).granted) return;
    const calendars = await Calendar.getCalendars(Calendar.EntityTypes.EVENT);
    for (const c of calendars) if (c.id === calendarId || isOurs(c)) await c.delete();
    await save({ calendarId: null });
  });
}

async function ourCalendar(): Promise<Calendar.ExpoCalendar> {
  const { calendarId, save } = usePhoneCalendarStore.getState();
  const calendars = await Calendar.getCalendars(Calendar.EntityTypes.EVENT);
  const found = calendars.find((c) => c.id === calendarId) ?? calendars.find(isOurs);
  const calendar =
    found ??
    (await Calendar.createCalendar({
      title: CALENDAR_NAME,
      name: CALENDAR_NAME,
      color: CALENDAR_COLOR,
      entityType: Calendar.EntityTypes.EVENT,
      ...(Platform.OS === "ios"
        ? { sourceId: Calendar.getDefaultCalendarSync().source.id }
        : { source: { name: CALENDAR_NAME, type: "LOCAL", isLocalAccount: true }, ownerAccount: CALENDAR_NAME, accessLevel: Calendar.CalendarAccessLevel.OWNER }),
    }));
  if (calendar.id !== calendarId) await save({ calendarId: calendar.id });
  return calendar;
}

/** Vrai si l'accès est toujours là ; retiré dans les réglages, le téléphone repasse « à connecter ». */
async function stillAllowed(): Promise<boolean> {
  const { on, save } = usePhoneCalendarStore.getState();
  if (!on) return false;
  const { granted } = await Calendar.getCalendarPermissions();
  if (!granted) await save({ on: false });
  return granted;
}

/** Met le calendrier « Passerelle » en accord avec `wanted`, du jour `from` (compris) au jour `to`. */
export function copyToPhone(wanted: CopiedEvent[], from: string, to: string): Promise<void> {
  return inTurn(async () => {
    if (!(await stillAllowed())) return;
    const android = Platform.OS === "android";
    const calendar = await ourCalendar();
    const start = parseDay(from);
    start.setHours(0, 0, 0, 0);
    const existing = (await calendar.listEvents(start, parseDay(to)))
      .map((event) => ({
        event,
        title: event.title,
        ...(event.allDay ? fromPhoneAllDay(new Date(event.startDate), new Date(event.endDate), android) : { start: new Date(event.startDate), end: new Date(event.endDate) }),
        allDay: !!event.allDay,
        location: event.location ?? "", notes: event.notes ?? "",
      }))
      // Commencé avant la période : du passé, on n'y touche plus.
      .filter((e) => e.start >= start);
    const { create, remove } = diffEvents(wanted, existing);
    for (const e of remove) await e.event.delete();
    // Sans alarme : les rappels viennent déjà de Passerelle.
    for (const e of create) {
      const when = e.allDay ? { ...toPhoneAllDay(e.start, e.end, android), allDay: true } : { startDate: e.start, endDate: e.end };
      await calendar.createEvent({ title: e.title, ...when, location: e.location, notes: e.notes, alarms: [] });
    }
  });
}

/** Les événements des autres calendriers affichés sur le téléphone, pour la semaine du lundi `week`. */
export async function readPhoneEvents(week: string): Promise<PhoneEvent[]> {
  if (!(await stillAllowed())) return [];
  const { calendarId } = usePhoneCalendarStore.getState();
  const calendars = (await Calendar.getCalendars(Calendar.EntityTypes.EVENT)).filter((c) => c.id !== calendarId && !isOurs(c) && c.isVisible !== false);
  // Une liste vide voudrait dire « tous les calendriers », donc le nôtre aussi.
  if (!calendars.length) return [];
  const start = parseDay(week);
  start.setHours(0, 0, 0, 0);
  const end = parseDay(addDays(week, 7));
  end.setHours(0, 0, 0, 0);
  const events = await Calendar.listEvents(calendars, start, end);
  return events
    .filter((e) => e.status !== Calendar.EventStatus.CANCELED)
    .map((e) => {
      const from = new Date(e.startDate);
      const to = new Date(e.endDate);
      const calendar = calendars.find((c) => c.id === e.calendarId);
      return {
        id: e.id,
        title: e.title?.trim() || "Sans titre",
        ...(e.allDay ? allDayRange(from, to, Platform.OS === "android") : { start: from.toISOString(), end: to.toISOString() }),
        allDay: !!e.allDay,
        location: e.location?.trim() ?? "",
        calendar: calendar?.title ?? "",
        color: /^#[0-9a-f]{6}$/i.test(calendar?.color ?? "") ? calendar!.color! : null,
      };
    });
}

/** Ouvre l'événement dans l'appli calendrier du téléphone. */
export async function openPhoneEvent(event: PhoneEvent): Promise<void> {
  const found = await Calendar.ExpoCalendarEvent.get(event.id);
  await found.openInCalendar(event.allDay ? undefined : { instanceStartDate: event.start });
}
