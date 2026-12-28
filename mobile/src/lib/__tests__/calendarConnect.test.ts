import { connectAppleCalendar } from "../calendarConnect";
import { calendarApi } from "../../api/resources";

// Seule la partie native est remplacée : les anciens noms (« …Async ») gardent
// leur vrai comportement, une erreur à chaque appel. (Chemin direct : le paquet
// n'expose pas ce fichier.)
const mockRequest = jest.fn();
jest.mock("../../../node_modules/expo-calendar/build/ExpoCalendar", () => {
  class Native {}
  return {
    __esModule: true,
    default: {
      ExpoCalendar: Native,
      ExpoCalendarEvent: Native,
      ExpoCalendarAttendee: Native,
      ExpoCalendarReminder: Native,
      requestCalendarPermissions: (...args: unknown[]) => mockRequest(...args),
    },
  };
});
jest.mock("../../api/resources", () => ({ calendarApi: { connectApple: jest.fn().mockResolvedValue({}) } }));

beforeEach(() => jest.clearAllMocks());

test("autorisation accordée : la connexion est enregistrée", async () => {
  mockRequest.mockResolvedValue({ status: "granted" });
  await expect(connectAppleCalendar()).resolves.toEqual({ ok: true });
  expect(calendarApi.connectApple).toHaveBeenCalledTimes(1);
});

test("autorisation refusée : un message dit quoi faire, rien n'est enregistré", async () => {
  mockRequest.mockResolvedValue({ status: "denied" });
  const res = await connectAppleCalendar();
  expect(res.ok).toBe(false);
  expect(res.reason).toMatch(/réglages du téléphone/);
  expect(calendarApi.connectApple).not.toHaveBeenCalled();
});
