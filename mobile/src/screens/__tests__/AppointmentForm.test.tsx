import renderer, { act } from "react-test-renderer";
import { AppointmentForm } from "../AppointmentForm";
import { DateField } from "../../components/DateField";
import { TimeField } from "../../components/TimeField";
import { TopBar } from "../../components/TopBar";
import { TextField } from "../../components/TextField";
import type { Task } from "../../api/types";

const mockCreate = jest.fn(async (_: unknown) => ({}));
const mockUpdate = jest.fn(async (_: unknown) => ({}));
jest.mock("@react-native-async-storage/async-storage", () => ({ __esModule: true, default: { getItem: async () => null, setItem: async () => {}, removeItem: async () => {} } }));
jest.mock("../../hooks/useApi", () => ({
  useMembers: () => ({ data: [] }),
  useCreateTask: () => ({ mutateAsync: mockCreate, isPending: false }),
  useUpdateTask: () => ({ mutateAsync: mockUpdate, isPending: false }),
}));
jest.mock("../../state/planningFilterStore", () => ({ usePlanningFilterStore: { getState: () => ({ checkHidden: jest.fn() }) } }));
jest.mock("../../lib/navigation", () => ({ goBack: jest.fn() }));
jest.mock("../../lib/notifications", () => ({ confirmReminderPermission: jest.fn() }));
jest.mock("../../components/Screen", () => ({ Screen: ({ children }: { children: unknown }) => children }));
jest.mock("../../components/KeyboardScrollView", () => ({ KeyboardScrollView: ({ children }: { children: unknown }) => children }));
jest.mock("../../components/TopBar", () => ({ TopBar: () => null }));
jest.mock("../../components/DateField", () => ({ DateField: () => null }));
jest.mock("../../components/TimeField", () => ({ TimeField: () => null }));
jest.mock("react-native-svg", () => {
  const { View } = jest.requireActual("react-native");
  return { __esModule: true, default: View, Path: View, Circle: View, Rect: View, Defs: View, LinearGradient: View, Stop: View };
});

const day = (d: number) => new Date(2026, 11, d, 12);
async function open(el: React.ReactElement) {
  let tree!: renderer.ReactTestRenderer;
  await act(async () => {
    tree = renderer.create(el);
  });
  const field = (type: React.ElementType, label: string) => tree.root.findAllByType(type).find((n) => n.props.label === label)!;
  return {
    tree,
    has: (type: React.ElementType, label: string) => !!field(type, label),
    set: (type: React.ElementType, label: string, v: unknown) => act(async () => (field(type, label).props.onChange ?? field(type, label).props.onChangeText)(v)),
    toggleAllDay: () => act(async () => tree.root.findAll((n) => n.props.accessibilityLabel === "Toute la journée" && n.props.onPress)[0].props.onPress()),
    save: () => act(async () => tree.root.findByType(TopBar).props.save.onPress()),
    disabled: () => tree.root.findByType(TopBar).props.save.disabled as boolean,
  };
}

beforeEach(() => jest.clearAllMocks());

test("événement : toute la journée, sans heure ; la fin suit le début", async () => {
  const f = await open(<AppointmentForm event />);
  expect(f.has(TimeField, "Heure de début")).toBe(false);
  await f.set(TextField, "Titre", "Noël");
  expect(f.disabled()).toBe(true);
  await f.set(DateField, "Du", day(25));
  await f.save();
  expect(mockCreate).toHaveBeenLastCalledWith(expect.objectContaining({ isEvent: true, allDay: true, time: "00:00", duration: 1440, appointmentDate: "2026-12-25", category: "Loisirs" }));
  await f.set(DateField, "Au", day(27));
  await f.set(DateField, "Du", day(26));
  await f.save();
  expect(mockCreate).toHaveBeenLastCalledWith(expect.objectContaining({ duration: 3 * 1440, appointmentDate: "2026-12-26" }));
});

test("événement avec une heure", async () => {
  const f = await open(<AppointmentForm event prefillTitle="Fête" />);
  await f.set(DateField, "Du", day(31));
  await f.toggleAllDay();
  await f.set(TimeField, "Heure de début", "19:00");
  expect(f.disabled()).toBe(true); // Finit à 10:00 le même jour.
  await f.set(TimeField, "Heure de fin", "23:00");
  await f.save();
  expect(mockCreate).toHaveBeenLastCalledWith(expect.objectContaining({ isEvent: true, allDay: false, time: "19:00", duration: 240 }));
});

test("modifier garde les jours ; un rendez-vous reste un rendez-vous", async () => {
  const task = { id: "e", title: "Ski", category: "Loisirs", appointmentDate: "2026-12-28", time: "00:00", duration: 5 * 1440, isEvent: true, allDay: true, memberIds: [], notes: "", location: "", reminders: ["eve"] } as unknown as Task;
  const f = await open(<AppointmentForm event existing={task} />);
  await f.save();
  expect(mockUpdate).toHaveBeenLastCalledWith({ id: "e", data: expect.objectContaining({ allDay: true, duration: 5 * 1440, appointmentDate: "2026-12-28", reminders: ["eve"] }) });
  const g = await open(<AppointmentForm prefillTitle="Dentiste" />);
  await g.set(DateField, "Date", day(30));
  await g.save();
  expect(mockCreate).toHaveBeenLastCalledWith(expect.objectContaining({ isEvent: false, allDay: false, time: "09:00", duration: 30, category: "Santé" }));
});
