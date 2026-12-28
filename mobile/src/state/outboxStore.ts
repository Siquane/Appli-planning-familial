import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import { enqueueInto, type OutboxItem } from "../lib/outboxQueue";

export const OUTBOX_KEY = "passerelle-outbox";

interface OutboxState {
  items: OutboxItem[];
  hydrated: boolean;
  /** The change on its way to the server right now (still first in the line until it is answered). */
  sendingId: string | null;
  setSending: (id: string | null) => void;
  hydrate: () => Promise<void>;
  enqueue: (item: OutboxItem) => void;
  /** Takes a change out of the line (sent, or turned down); `after` may adjust what is left. */
  settle: (id: string, after?: (rest: OutboxItem[]) => OutboxItem[]) => void;
  clear: () => Promise<void>;
}

const save = (items: OutboxItem[]) => AsyncStorage.setItem(OUTBOX_KEY, JSON.stringify(items)).catch(() => {});

let hydrating: Promise<void> | null = null;

// The changes made without a connection, kept on the phone until they are sent.
export const useOutboxStore = create<OutboxState>((set, get) => ({
  items: [],
  hydrated: false,
  sendingId: null,
  setSending: (sendingId) => set({ sendingId }),
  hydrate: () => {
    if (get().hydrated) return Promise.resolve();
    // Shared by everyone who asks at the same time: reading twice would double the line.
    hydrating ??= (async () => {
      let stored: OutboxItem[] = [];
      try {
        const raw = await AsyncStorage.getItem(OUTBOX_KEY);
        if (raw) stored = JSON.parse(raw) as OutboxItem[];
      } catch {
        // Unreadable: start from an empty line.
      }
      // Signed out meanwhile (clear): what was stored belongs to the account that left.
      if (get().hydrated) return;
      // Whatever was queued before the app finished loading goes after what was stored.
      const items = [...stored, ...get().items];
      set({ items, hydrated: true });
      if (stored.length > 0) save(items);
    })().finally(() => {
      hydrating = null;
    });
    return hydrating;
  },
  enqueue: (item) => {
    const items = enqueueInto(get().items, item, get().sendingId);
    set({ items });
    save(items);
  },
  settle: (id, after = (rest) => rest) => {
    // Read again: changes may have joined the line while this one was on its way.
    const items = get().items;
    if (!items.some((i) => i.id === id)) return;
    const next = after(items.filter((i) => i.id !== id));
    set({ items: next });
    save(next);
  },
  clear: async () => {
    set({ items: [], hydrated: true });
    await AsyncStorage.removeItem(OUTBOX_KEY).catch(() => {});
  },
}));
