import { useChildSpaceStore } from "../state/childSpaceStore";
import { useEffect } from "react";
import { useMeals, useMembers, useMonthlyBudget, useNotes, useRecipes, useSchoolHolidays, useShoppingList, useTasks, useWorkWeeks } from "../hooks/useApi";
import { applyWorkWeeksAhead } from "../lib/workWeeks";
import { applyHolidayModeAhead } from "../lib/schoolHolidays";
import { currentMonth } from "../lib/money";
import { buildSnapshot } from "./snapshot";
import { refreshWidgets } from "./refresh";

/** Keeps the widgets in step with the app's data while signed in. */
export function useWidgetSync() {
  const { data: tasks } = useTasks();
  const { data: meals } = useMeals();
  const { data: recipes } = useRecipes();
  const { data: budget } = useMonthlyBudget(currentMonth());
  const { data: shopping } = useShoppingList();
  const { data: members } = useMembers();
  const { data: notes } = useNotes();
  // Pendant les vacances, les widgets montrent le planning des vacances (école et sport suspendus…).
  const { data: schoolHolidays } = useSchoolHolidays();
  const { data: workWeeks } = useWorkWeeks();
  // « Espace de Jules » ouvert : le budget chargé est celui de l'enfant, pas pour les widgets.
  const inChildSpace = useChildSpaceStore((s) => !!s.memberId);

  useEffect(() => {
    if (!tasks || !meals || inChildSpace) return;
    const timer = setTimeout(() => refreshWidgets(buildSnapshot(applyHolidayModeAhead(applyWorkWeeksAhead(tasks, workWeeks ?? []), schoolHolidays?.holidays ?? []), meals, recipes ?? [], budget, shopping ?? [], members ?? [], new Date(), notes ?? [])), 500);
    return () => clearTimeout(timer);
  }, [tasks, meals, recipes, budget, shopping, members, notes, inChildSpace, schoolHolidays, workWeeks]);
}
