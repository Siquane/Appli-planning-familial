jest.mock("@react-native-async-storage/async-storage", () => ({ __esModule: true, default: { getItem: jest.fn(), setItem: jest.fn(), removeItem: jest.fn() } }));

import { useToastStore } from "../../state/toastStore";
import { queryClient } from "../queryClient";

const fail = (e: Error) => queryClient.getMutationCache().build(queryClient, { mutationFn: () => Promise.reject(e) }).execute(undefined).catch(() => {});

describe("a change that fails", () => {
  beforeEach(() => useToastStore.getState().hide());
  afterEach(() => queryClient.clear());

  it("is always said, even when the screen has no message for it", async () => {
    await fail(new Error("Ce groupe est archivé. Réactive-le pour le modifier."));
    expect(useToastStore.getState().message).toBe("Ce groupe est archivé. Réactive-le pour le modifier.");
  });

  it("stays silent for a refusal that opens the Premium page", async () => {
    await fail(Object.assign(new Error("Réservé à Premium"), { code: "premium_required" }));
    expect(useToastStore.getState().message).toBeNull();
  });
});
