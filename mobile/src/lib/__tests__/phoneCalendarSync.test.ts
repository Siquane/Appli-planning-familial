import AsyncStorage from "@react-native-async-storage/async-storage";
import { connectPhoneCalendar, copyToPhone, disconnectPhoneCalendar, readPhoneEvents } from "../phoneCalendarSync";
import { usePhoneCalendarStore } from "../../state/phoneCalendarStore";
import type { CopiedEvent } from "../phoneCalendar";

// Un petit téléphone en mémoire. Les anciens noms (« …Async »), qui échouent
// toujours depuis expo-calendar 58, n'y existent pas.
type Ev = { id: string; calendarId: string; title: string; startDate: string; endDate: string; allDay?: boolean; location: string | null; notes: string | null };
const mockPhone = { granted: true, calendars: [] as { id: string; title: string; source: object }[], events: [] as Ev[], next: 1, deleted: 0 };

jest.mock("@react-native-async-storage/async-storage", () => {
  const data = new Map<string, string>();
  return { __esModule: true, default: { getItem: async (k: string) => data.get(k) ?? null, setItem: async (k: string, v: string) => void data.set(k, v), removeItem: async (k: string) => void data.delete(k) } };
});
jest.mock("expo-calendar", () => {
  const overlap = (e: Ev, a: Date, b: Date) => new Date(e.startDate) < b && new Date(e.endDate) > a;
  const wrap = (e: Ev) => ({ ...e, delete: async () => { mockPhone.deleted++; mockPhone.events = mockPhone.events.filter((x) => x !== e); } });
  const calendar = (c: { id: string }) => ({
    ...c,
    listEvents: async (a: Date, b: Date) => mockPhone.events.filter((e) => e.calendarId === c.id && overlap(e, a, b)).map(wrap),
    createEvent: async (d: { startDate: Date; endDate: Date }) => mockPhone.events.push({ ...(d as unknown as Ev), id: `e${mockPhone.next++}`, calendarId: c.id, startDate: d.startDate.toISOString(), endDate: d.endDate.toISOString() }),
    delete: async () => {
      mockPhone.calendars = mockPhone.calendars.filter((x) => x.id !== c.id);
      mockPhone.events = mockPhone.events.filter((e) => e.calendarId !== c.id);
    },
  });
  return {
    EntityTypes: { EVENT: "event" },
    EventStatus: { CANCELED: "canceled" },
    CalendarAccessLevel: { OWNER: "owner" },
    requestCalendarPermissions: async () => ({ status: mockPhone.granted ? "granted" : "denied" }),
    getCalendarPermissions: async () => ({ granted: mockPhone.granted }),
    getCalendars: async () => mockPhone.calendars.map(calendar),
    getDefaultCalendarSync: () => ({ source: { id: "s" } }),
    createCalendar: async (d: { title: string }) => {
      const c = { id: `c${mockPhone.next++}`, title: d.title, source: { type: "LOCAL", name: "Passerelle" } };
      mockPhone.calendars.push(c);
      return calendar(c);
    },
    listEvents: async (cs: { id: string }[], a: Date, b: Date) => mockPhone.events.filter((e) => cs.some((c) => c.id === e.calendarId) && overlap(e, a, b)),
  };
});

const ev = (title: string, day: number): CopiedEvent => ({ title, start: new Date(2027, 0, day, 10), end: new Date(2027, 0, day, 11), allDay: false, location: "", notes: "" });
const copy = (events: CopiedEvent[]) => copyToPhone(events, "2027-01-04", "2028-01-04");
const titles = () => mockPhone.events.map((e) => e.title).sort();

beforeEach(async () => {
  Object.assign(mockPhone, { granted: true, calendars: [{ id: "perso", title: "Perso", source: { type: "com.google", name: "moi" } }], events: [], deleted: 0 });
  mockPhone.events.push({ id: "p", calendarId: "perso", title: "Coiffeur", startDate: new Date(2027, 0, 5, 10).toISOString(), endDate: new Date(2027, 0, 5, 11).toISOString(), location: null, notes: null });
  await usePhoneCalendarStore.getState().save({ on: false, copy: "all", calendarId: null });
});

test("refus : un message dit quoi faire et rien n'est relié", async () => {
  mockPhone.granted = false;
  const res = await connectPhoneCalendar();
  expect(res).toMatchObject({ ok: false, reason: expect.stringMatching(/réglages du téléphone/) });
  expect(usePhoneCalendarStore.getState().on).toBe(false);
});

test("copie sans doublon, puis seulement ce qui change", async () => {
  await connectPhoneCalendar();
  await Promise.all([copy([ev("Foot", 5), ev("Danse", 6)]), copy([ev("Foot", 5), ev("Danse", 6)])]);
  expect(titles()).toEqual(["Coiffeur", "Danse", "Foot"]);
  expect(mockPhone.deleted).toBe(0);
  await copy([ev("Foot", 7)]);
  expect(titles()).toEqual(["Coiffeur", "Foot"]);
  expect(mockPhone.calendars).toHaveLength(2);
});

test("une journée entière n'est pas recopiée à chaque fois", async () => {
  await connectPhoneCalendar();
  const party: CopiedEvent = { ...ev("Fête", 4), start: new Date(2027, 0, 4), end: new Date(2027, 0, 6), allDay: true };
  await copy([party]);
  await copy([party]);
  expect(titles()).toEqual(["Coiffeur", "Fête"]);
  expect(mockPhone.events.at(-1)).toMatchObject({ allDay: true });
  expect(mockPhone.deleted).toBe(0);
});

test("le Planning lit les autres calendriers, jamais la copie", async () => {
  await connectPhoneCalendar();
  await copy([ev("Foot", 5)]);
  expect((await readPhoneEvents("2027-01-04")).map((e) => e.title)).toEqual(["Coiffeur"]);
  // Aucun autre calendrier : rien, et surtout pas le nôtre.
  mockPhone.calendars = mockPhone.calendars.filter((c) => c.id !== "perso");
  expect(await readPhoneEvents("2027-01-04")).toEqual([]);
});

test("déconnecter retire la copie et garde les autres calendriers", async () => {
  await connectPhoneCalendar();
  await copy([ev("Foot", 5)]);
  await disconnectPhoneCalendar();
  expect(titles()).toEqual(["Coiffeur"]);
  expect(mockPhone.calendars.map((c) => c.id)).toEqual(["perso"]);
  // Une copie encore en attente ne recrée rien.
  await copy([ev("Foot", 5)]);
  expect(titles()).toEqual(["Coiffeur"]);
  expect(JSON.parse((await AsyncStorage.getItem("passerelle-phone-calendar"))!)).toMatchObject({ on: false, calendarId: null });
});

test("accès retiré dans les réglages : repasse « à connecter »", async () => {
  await connectPhoneCalendar();
  mockPhone.granted = false;
  await copy([ev("Foot", 5)]);
  expect(usePhoneCalendarStore.getState().on).toBe(false);
  expect(titles()).toEqual(["Coiffeur"]);
});
