import { useMemo } from "react";
import { ScrollView, View } from "react-native";
import { router } from "expo-router";
import { Chip } from "../src/components/Chip";
import { Screen } from "../src/components/Screen";
import { Text } from "../src/components/Text";
import { Card } from "../src/components/Card";
import { TopBar } from "../src/components/TopBar";
import { SunIcon } from "../src/components/icons";
import { useSchoolHolidays, useTasks, useUpdateTask } from "../src/hooks/useApi";
import { holidayChoice, holidayPatch, shiftTime, type HolidayChoice } from "../src/lib/schoolHolidays";
import { useToastStore } from "../src/state/toastStore";
import { errorText } from "../src/lib/errors";
import { useIsChildAccount } from "../src/state/authStore";
import { WEEKDAYS_SHORT } from "../src/lib/weekdays";
import { dayKey } from "../src/lib/appointments";
import { color, space, gutter } from "../src/theme/tokens";
import type { Task } from "../src/api/types";

const CHOICES: { key: Exclude<HolidayChoice, "other">; label: string }[] = [
  { key: "keep", label: "Pareil" },
  { key: "plus2", label: "+2 h" },
  { key: "off", label: "Suspendue" },
];

// « Tâches pendant les vacances » : la veille des vacances (notification de
// 18 h) ou depuis le bandeau, un choix par tâche récurrente. Les tâches créées
// ensemble sur plusieurs jours forment une seule ligne. Le réglage est gardé
// pour les vacances suivantes.
export default function HolidayTasksScreen() {
  const isChild = useIsChildAccount();
  const { data: tasks = [] } = useTasks();
  const { data: school } = useSchoolHolidays();
  const updateTask = useUpdateTask();

  const groups = useMemo(() => {
    const map = new Map<string, Task[]>();
    for (const t of tasks) {
      if (t.appointmentDate) continue;
      const key = t.seriesId ?? t.id;
      map.set(key, [...(map.get(key) ?? []), t]);
    }
    return [...map.values()]
      .map((g) => g.sort((a, b) => a.weekday - b.weekday))
      .sort((a, b) => a[0].time.localeCompare(b[0].time) || a[0].title.localeCompare(b[0].title));
  }, [tasks]);

  async function choose(group: Task[], choice: Exclude<HolidayChoice, "other">) {
    try {
      for (const t of group) await updateTask.mutateAsync({ id: t.id, data: holidayPatch(t, choice) });
    } catch (e) {
      useToastStore.getState().show(errorText(e, "enregistrer ce choix"));
    }
  }

  const next = school?.holidays.find((h) => h.end >= dayKey(new Date()));

  return (
    <Screen scroll={false} padded={false} techGrid>
      <TopBar title="Tâches pendant les vacances" onBack={() => router.back()} />
      <ScrollView contentContainerStyle={{ padding: gutter, gap: space.md }} showsVerticalScrollIndicator={false}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}>
          <SunIcon size={18} color={color.amber} />
          <Text tone="muted" size={13} style={{ flex: 1 }}>
            {next ? `${next.name} : ` : ""}choisis pour chaque tâche. Ton choix est gardé pour les prochaines vacances.
          </Text>
        </View>

        {isChild ? (
          <Card>
            <Text size={13} tone="muted">
              Demande à un parent de régler les tâches pour les vacances.
            </Text>
          </Card>
        ) : groups.length === 0 ? (
          <Card>
            <Text size={13} tone="muted" center>
              Aucune tâche de la semaine type pour l'instant.
            </Text>
          </Card>
        ) : (
          groups.map((group) => {
            const first = group[0];
            const choice = holidayChoice(first);
            const days = group.map((t) => WEEKDAYS_SHORT[t.weekday]).join(" · ");
            const detail =
              choice === "plus2" ? `À ${shiftTime(first.time, 120)} pendant les vacances` : choice === "other" ? `À ${first.holidayTime} pendant les vacances` : choice === "off" ? "Pas pendant les vacances" : "Comme d'habitude";
            return (
              <Card key={first.seriesId ?? first.id} style={{ gap: space.sm }}>
                <View>
                  <Text size={15} weight="semibold" numberOfLines={2}>
                    {first.title}
                  </Text>
                  <Text size={12} tone="faint">
                    {days} · {first.time} · {first.category}
                  </Text>
                </View>
                <View style={{ flexDirection: "row", gap: space.xs }}>
                  {CHOICES.map((c) => (
                    <Chip key={c.key} label={c.label} selected={choice === c.key} onPress={() => void choose(group, c.key)} size="sm" fill />
                  ))}
                </View>
                <Text size={12} tone="muted">
                  {detail}
                </Text>
              </Card>
            );
          })
        )}
      </ScrollView>
    </Screen>
  );
}
