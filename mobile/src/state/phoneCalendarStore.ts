import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import type { CopyChoice } from "../lib/phoneCalendar";

// Lien avec le calendrier de ce téléphone (rien sur le serveur : chaque
// téléphone de la famille a le sien).
const KEY = "passerelle-phone-calendar";

interface Saved {
  on: boolean;
  copy: CopyChoice;
  /** Le calendrier « Passerelle » créé sur ce téléphone. */
  calendarId: string | null;
}

interface PhoneCalendarState extends Saved {
  hydrated: boolean;
  hydrate: () => Promise<void>;
  save: (patch: Partial<Saved>) => Promise<void>;
}

export const usePhoneCalendarStore = create<PhoneCalendarState>((set, get) => ({
  hydrated: false,
  on: false,
  copy: "all",
  calendarId: null,
  hydrate: async () => {
    if (get().hydrated) return;
    const raw = await AsyncStorage.getItem(KEY).catch(() => null);
    let saved: Partial<Saved> = {};
    try {
      saved = raw ? JSON.parse(raw) : {};
    } catch {
      // Illisible : comme jamais relié.
    }
    // Changé entre-temps (« Connecter » touché tout de suite) : on garde le plus récent.
    if (!get().hydrated) set({ on: !!saved.on, copy: saved.copy === "appointments" ? "appointments" : "all", calendarId: saved.calendarId ?? null, hydrated: true });
  },
  save: async (patch) => {
    await get().hydrate();
    set(patch);
    const { on, copy, calendarId } = get();
    await AsyncStorage.setItem(KEY, JSON.stringify({ on, copy, calendarId })).catch(() => {});
  },
}));
