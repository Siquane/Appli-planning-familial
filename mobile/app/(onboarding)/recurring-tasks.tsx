import { useState } from "react";
import { Pressable } from "../../src/components/Touchable";
import { View } from "react-native";
import { router } from "expo-router";
import { Screen } from "../../src/components/Screen";
import { Text } from "../../src/components/Text";
import { TextField } from "../../src/components/TextField";
import { ScheduleTimes } from "../../src/components/ScheduleTimes";
import { allTimesValid, describeSchedule, resolveTimes, type DayTimes } from "../../src/lib/dayTimes";
import { Chip } from "../../src/components/Chip";
import { ReminderToggle } from "../../src/components/ReminderToggle";
import { Card } from "../../src/components/Card";
import { Button } from "../../src/components/Button";
import { StepDots } from "../../src/components/StepDots";
import { PlusIcon, TrashIcon, RecurringIcon } from "../../src/components/icons";
import { useCreateTask } from "../../src/hooks/useApi";
import { useToastStore } from "../../src/state/toastStore";
import { confirmReminderPermission } from "../../src/lib/notifications";
import { WEEKDAYS_SHORT } from "../../src/lib/weekdays";
import { color, space } from "../../src/theme/tokens";
import type { Category, Weekday } from "../../src/api/types";
import { errorText } from "../../src/lib/errors";
import { newSeriesId } from "../../src/lib/taskSeries";

const CATEGORIES: Category[] = ["École", "Travail", "Maison", "Santé", "Loisirs", "Sport"];

interface Draft {
  key: string;
  title: string;
  weekdays: Weekday[];
  /** Time for each selected day (the same everywhere unless set per day). */
  times: DayTimes;
  category: Category;
  reminder: boolean;
}

export default function RecurringTasksOnboardingScreen() {
  const createTask = useCreateTask();
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [saving, setSaving] = useState(false);

  const [title, setTitle] = useState("");
  const [weekdays, setWeekdays] = useState<Weekday[]>([]);
  const [time, setTime] = useState("17:00");
  const [perDayTimes, setPerDayTimes] = useState(false);
  const [dayTimes, setDayTimes] = useState<DayTimes>({});
  const [category, setCategory] = useState<Category>("Maison");
  const [reminder, setReminder] = useState(false);

  function toggleWeekday(w: Weekday) {
    setWeekdays((prev) => (prev.includes(w) ? prev.filter((x) => x !== w) : [...prev, w]));
  }

  const times = resolveTimes(weekdays, time, perDayTimes, dayTimes);
  const canAdd = title.trim().length > 0 && weekdays.length > 0 && allTimesValid(times);

  function addDraft() {
    if (!canAdd) return;
    setDrafts((prev) => [...prev, { key: `${Date.now()}-${prev.length}`, title: title.trim(), weekdays, times, category, reminder }]);
    setTitle("");
    setWeekdays([]);
    setTime("17:00");
    setPerDayTimes(false);
    setDayTimes({});
    setCategory("Maison");
    setReminder(false);
  }

  function removeDraft(key: string) {
    setDrafts((prev) => prev.filter((d) => d.key !== key));
  }

  async function onContinue() {
    if (drafts.length === 0) {
      router.push("/(onboarding)/notifications");
      return;
    }
    setSaving(true);
    try {
      for (const draft of drafts) {
        const seriesId = draft.weekdays.length > 1 ? newSeriesId() : null;
        for (const weekday of draft.weekdays) {
          await createTask.mutateAsync({
            title: draft.title,
            category: draft.category,
            weekday,
            time: draft.times[weekday] ?? "17:00",
            duration: 30,
            priority: "medium",
            deadlineWeekday: null,
            recurring: true,
            reminder: draft.reminder,
            flexible: false,
            memberIds: [],
            notes: "",
            seriesId,
          });
        }
      }
      useToastStore.getState().show(drafts.length > 1 ? "Tâches récurrentes créées." : "Tâche récurrente créée.");
      router.push("/(onboarding)/notifications");
    } catch (e) {
      useToastStore.getState().show(errorText(e, "créer les tâches récurrentes"));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Screen keyboard style={{ justifyContent: "space-between", flexGrow: 1 }}>
      <View style={{ gap: space.lg }}>
        <View style={{ gap: space.xs }}>
          <Text heading weight="semibold" size={22}>
            Ce qui revient chaque semaine
          </Text>
          <Text tone="muted" size={15}>
            Elles reviennent toutes seules chaque semaine dans le planning.
          </Text>
        </View>

        {drafts.length > 0 && (
          <View style={{ gap: space.sm }}>
            {drafts.map((d) => (
              <Card key={d.key} row style={{ alignItems: "center" }}>
                <RecurringIcon size={13} color={color.accent400} />
                <View style={{ flex: 1, marginLeft: space.sm }}>
                  <Text size={15} weight="medium">
                    {d.title}
                  </Text>
                  <Text size={12} tone="faint">
                    {describeSchedule(d.times)} · {d.category}
                    {d.reminder ? " · Rappel" : ""}
                  </Text>
                </View>
                <Pressable onPress={() => removeDraft(d.key)} accessibilityLabel={`Supprimer ${d.title}`}>
                  <TrashIcon size={16} color={color.neutral500} />
                </Pressable>
              </Card>
            ))}
          </View>
        )}

        <View style={{ gap: space.sm }}>
          <TextField label="Titre" value={title} onChangeText={setTitle} placeholder="Ex. Piano, Devoirs, Sport..." />

          <View style={{ gap: space.sm }}>
            <Text size={13} tone="muted">
              Jours
            </Text>
            <View style={{ flexDirection: "row", gap: space.xs }}>
              {WEEKDAYS_SHORT.map((label, i) => (
                <Chip key={label} label={label} selected={weekdays.includes(i as Weekday)} onPress={() => toggleWeekday(i as Weekday)} size="sm" fill />
              ))}
            </View>
          </View>

          <ScheduleTimes
            weekdays={weekdays}
            time={time}
            onTimeChange={setTime}
            perDay={perDayTimes}
            onPerDayChange={setPerDayTimes}
            dayTimes={dayTimes}
            onDayTimesChange={setDayTimes}
          />

          <View style={{ gap: space.sm }}>
            <Text size={13} tone="muted">
              Catégorie
            </Text>
            <View style={{ flexDirection: "row", gap: space.xs }}>
              {CATEGORIES.map((c) => (
                <Chip key={c} label={c} selected={category === c} onPress={() => setCategory(c)} size="sm" fill />
              ))}
            </View>
          </View>

          <ReminderToggle
            value={reminder}
            onChange={(next) => {
              setReminder(next);
              if (next) confirmReminderPermission();
            }}
          />

          <Button label="Ajouter une tâche récurrente" icon={<PlusIcon size={18} color={color.text} />} variant="secondary" block onPress={addDraft} disabled={!canAdd} />
        </View>
      </View>

      <View style={{ gap: space.sm, alignItems: "center" }}>
        <StepDots step={3} total={5} />
        <Button label="Continuer" variant="primary" block onPress={onContinue} loading={saving} />
        <Button label="Plus tard" variant="ghost" block onPress={() => router.push("/(onboarding)/notifications")} />
      </View>
    </Screen>
  );
}
