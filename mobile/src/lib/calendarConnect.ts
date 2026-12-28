import * as WebBrowser from "expo-web-browser";
import * as Calendar from "expo-calendar";
import { API_URL } from "../api/client";
import { calendarApi } from "../api/resources";

// Google/Microsoft go through the server's OAuth round-trip: the browser
// can't carry an Authorization header, so the app first asks for a one-time
// ticket (2 min) that rides on /start, and the server redirects back to the
// app's "passerelle://calendar-connected" deep link when the exchange finishes
// (see server/src/routes/calendar.ts). The session itself never goes in a URL.
export async function startOAuthConnect(provider: "google" | "microsoft"): Promise<{ ok: boolean }> {
  const { ticket } = await calendarApi.ticket(provider);
  const url = `${API_URL}/calendar/${provider}/start?ticket=${encodeURIComponent(ticket)}`;
  const result = await WebBrowser.openAuthSessionAsync(url, "passerelle://calendar-connected");
  if (result.type !== "success") return { ok: false };
  return { ok: /[?&]status=connected/.test(result.url) };
}

// The phone's own calendar has no OAuth: this asks for the system permission,
// then records the connection server-side so GET /calendar/status stays
// consistent across all three providers. Nothing writes events there yet.
export async function connectAppleCalendar(): Promise<{ ok: boolean; reason?: string }> {
  // Without the « Async » suffix: since SDK 58 the old names, still exported
  // by expo-calendar, always throw.
  const { status } = await Calendar.requestCalendarPermissions();
  if (status !== "granted") return { ok: false, reason: PERMISSION_REFUSED };
  await calendarApi.connectApple();
  return { ok: true };
}

const PERMISSION_REFUSED = "Accès au calendrier refusé. Autorise-le dans les réglages du téléphone (Applications, Passerelle, Autorisations), puis réessaie.";
