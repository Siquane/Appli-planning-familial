import { useEffect, useMemo, useState } from "react";
import { errorText } from "../../src/lib/errors";
import { View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { KeyboardScrollView } from "../../src/components/KeyboardScrollView";
import { Screen } from "../../src/components/Screen";
import { Text } from "../../src/components/Text";
import { TextField } from "../../src/components/TextField";
import { Chip } from "../../src/components/Chip";
import { Button } from "../../src/components/Button";
import { TopBar } from "../../src/components/TopBar";
import { useDeleteMeal, useMeals, useRecipes, useSetMeal } from "../../src/hooks/useApi";
import { useToastStore } from "../../src/state/toastStore";
import { space, gutter } from "../../src/theme/tokens";
import { WEEKDAYS_FULL } from "../../src/lib/weekdays";
import { weekKey } from "../../src/lib/stars";
import type { MealType, Weekday } from "../../src/api/types";

export default function MealEditScreen() {
  const { week: weekParam, weekday: weekdayParam, type } = useLocalSearchParams<{ week?: string; weekday: string; type: MealType }>();
  const weekday = Number(weekdayParam) as Weekday;
  const week = typeof weekParam === "string" && /^\d{4}-\d{2}-\d{2}$/.test(weekParam) ? weekParam : weekKey();

  const { data: meals = [] } = useMeals(week);
  const { data: recipes = [] } = useRecipes();
  const setMeal = useSetMeal();
  const deleteMeal = useDeleteMeal();

  const existing = useMemo(() => meals.find((m) => m.weekday === weekday && m.type === type), [meals, weekday, type]);

  const [title, setTitle] = useState("");
  const [recipeId, setRecipeId] = useState<string | null>(null);
  const [notes, setNotes] = useState("");

  useEffect(() => {
    if (!existing) return;
    setTitle(existing.title);
    setRecipeId(existing.recipeId);
    setNotes(existing.notes);
  }, [existing]);

  const saving = setMeal.isPending || deleteMeal.isPending;

  async function onSave() {
    if (!title.trim() && !recipeId) {
      useToastStore.getState().show("Écris le nom du plat, ou choisis une recette.");
      return;
    }
    try {
      await setMeal.mutateAsync({ week, weekday, type, title: title.trim(), recipeId, notes });
      useToastStore.getState().show("Repas enregistré.");
      router.back();
    } catch (e) {
      useToastStore.getState().show(errorText(e, "enregistrer le repas"));
    }
  }

  async function onClear() {
    if (!existing) {
      router.back();
      return;
    }
    try {
      await deleteMeal.mutateAsync(existing.id);
      useToastStore.getState().show("Repas supprimé.");
      router.back();
    } catch (e) {
      useToastStore.getState().show(errorText(e, "supprimer le repas"));
    }
  }

  return (
    <Screen scroll={false} padded={false}>
      <TopBar title={`${type} · ${WEEKDAYS_FULL[weekday]}`} onBack={() => router.back()} save={{ onPress: onSave, loading: saving }} />
      <KeyboardScrollView contentContainerStyle={{ padding: gutter, gap: space.section }} showsVerticalScrollIndicator={false}>
        <TextField label="Titre" value={title} onChangeText={setTitle} placeholder="Ex. Pâtes bolognaise" />

        {recipes.length > 0 && (
          <View style={{ gap: space.sm }}>
            <Text size={13} tone="muted">
              Lier une recette (facultatif)
            </Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
              <Chip label="Aucune" selected={recipeId === null} onPress={() => setRecipeId(null)} size="sm" />
              {recipes.map((r) => (
                <Chip key={r.id} label={r.title} selected={recipeId === r.id} onPress={() => setRecipeId(r.id)} size="sm" />
              ))}
            </View>
          </View>
        )}

        <TextField label="Notes" value={notes} onChangeText={setNotes} multiline placeholder="Allergies, portions, à préparer la veille..." />

        <Button label="Enregistrer" variant="primary" block onPress={onSave} loading={saving} />
        {existing && <Button label="Supprimer ce repas" variant="secondary" block onPress={onClear} loading={saving} />}
      </KeyboardScrollView>
    </Screen>
  );
}
