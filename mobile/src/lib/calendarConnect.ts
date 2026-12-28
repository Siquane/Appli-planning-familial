import * as WebBrowser from "expo-web-browser";
import { API_URL } from "../api/client";
import { calendarApi } from "../api/resources";

// (The phone's own calendar: see phoneCalendarSync.ts.)
//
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
