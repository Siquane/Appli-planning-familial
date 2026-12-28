import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import type { Member, Task } from "../api/types";
import { hiddenMessage, hidingFilters } from "../lib/planningFilter";
import { useToastStore } from "./toastStore";

// Filtre du Planning par membre de la famille, gardé sur ce téléphone
// (sur le téléphone d'un enfant, il retrouve directement son planning).
// Liste vide = tout le monde. Même chose pour les catégories (vide = toutes).
const KEY = "passerelle-planning-filter";
const CATEGORY_KEY = "passerelle-planning-filter-categories";
// Tâches récurrentes masquées ou non (non par défaut).
const RECURRING_KEY = "passerelle-planning-hide-recurring";

const strings = (raw: string | null): string[] | null => {
  try {
    const v = raw ? JSON.parse(raw) : [];
    return Array.isArray(v) ? v.filter((x) => typeof x === "string") : null;
  } catch {
    return null; // filtre illisible : pas de filtre
  }
};

interface PlanningFilterState {
  memberIds: string[];
  hydrate: () => Promise<void>;
  categories: string[];
  setMemberIds: (ids: string[]) => void;
  setCategories: (categories: string[]) => void;
  hideRecurring: boolean;
  setHideRecurring: (hide: boolean) => void;
  /** Ce qui vient d'être enregistré mais que le filtre cache : le Planning le dit. */
  hidden: { title: string; filters: string[] } | null;
  /** À appeler après un enregistrement. */
  checkHidden: (saved: Pick<Task, "title" | "category" | "memberIds" | "recurring">, members: Pick<Member, "id" | "name">[]) => Promise<void>;
  dismissHidden: () => void;
  showAll: () => void;
}

export const usePlanningFilterStore = create<PlanningFilterState>((set, get) => ({
  memberIds: [],
  categories: [],
  hideRecurring: false,
  hydrate: async () => {
    const [ids, cats, hide] = await Promise.all([
      AsyncStorage.getItem(KEY).catch(() => null),
      AsyncStorage.getItem(CATEGORY_KEY).catch(() => null),
      AsyncStorage.getItem(RECURRING_KEY).catch(() => null),
    ]);
    set({ memberIds: strings(ids) ?? [], categories: strings(cats) ?? [], hideRecurring: hide === "1" });
  },
  setMemberIds: (memberIds) => {
    set({ memberIds, hidden: null });
    AsyncStorage.setItem(KEY, JSON.stringify(memberIds)).catch(() => {});
  },
  setCategories: (categories) => {
    set({ categories, hidden: null });
    AsyncStorage.setItem(CATEGORY_KEY, JSON.stringify(categories)).catch(() => {});
  },
  setHideRecurring: (hideRecurring) => {
    set({ hideRecurring, hidden: null });
    AsyncStorage.setItem(RECURRING_KEY, hideRecurring ? "1" : "0").catch(() => {});
  },
  hidden: null,
  checkHidden: async (saved, members) => {
    // Écran ouvert depuis un widget : le filtre n'a peut-être pas encore été lu.
    await get().hydrate();
    const filters = hidingFilters(saved, get(), members);
    const hidden = filters.length ? { title: saved.title, filters } : null;
    set({ hidden });
    // Aussi en haut de l'écran : le Planning peut être déroulé plus bas que la carte.
    if (hidden) useToastStore.getState().show(hiddenMessage(hidden));
  },
  dismissHidden: () => set({ hidden: null }),
  showAll: () => {
    get().setMemberIds([]);
    get().setCategories([]);
    get().setHideRecurring(false);
  },
}));
