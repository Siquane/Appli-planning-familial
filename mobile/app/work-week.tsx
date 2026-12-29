import { useState } from "react";
import { Alert, ScrollView, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { Screen } from "../src/components/Screen";
import { Text } from "../src/components/Text";
import { Card } from "../src/components/Card";
import { Chip } from "../src/components/Chip";
import { Button } from "../src/components/Button";
import { TimeField } from "../src/components/TimeField";
import { TopBar } from "../src/components/TopBar";
import { WeekNav } from "../src/components/WeekNav";
import { useConstraints, useMembers, useSaveWorkWeek, useTasks, useWorkWeeks } from "../src/hooks/useApi";
import { shiftWeek, shortDate } from "../src/lib/appointments";
import { errorText } from "../src/lib/errors";
import { goBack, useBackFallback } from "../src/lib/navigation";
import { weekKey } from "../src/lib/stars";
import { dayOfWeek, WEEKDAYS_FULL, WEEKDAYS_SHORT } from "../src/lib/weekdays";
import { workSummary } from "../src/lib/workHours";
import { defaultGroups, weekChanges, weekDays, weekInText, workTaskGroups, type WorkDay } from "../src/lib/workWeeks";
import { useAuthStore, useIsChildAccount } from "../src/state/authStore";
import { useToastStore } from "../src/state/toastStore";
import type { Member, Task, Weekday, WorkHours, WorkWeek } from "../src/api/types";
import { gutter, space } from "../src/theme/tokens";

const toast = (m: string) => useToastStore.getState().show(m);

// « Une semaine différente » : d'autres heures de travail, jour par jour, pour
// une seule semaine. Les horaires habituels reviennent tout seuls ensuite.
export default function WorkWeekScreen() {
  const params = useLocalSearchParams<{ week?: string }>();
  const current = weekKey();
  const [week, setWeek] = useState(params.week && params.week >= current ? params.week : current);
  const isChild = useIsChildAccount();
  const { data: constraints } = useConstraints();
  const { data: weeks } = useWorkWeeks();
  const { data: tasks } = useTasks();
  const { data: members } = useMembers();
  useBackFallback("/schedule");

  const nav = <WeekNav week={week} current={current} onPrev={() => week > current && setWeek(shiftWeek(week, -1))} onNext={() => setWeek(shiftWeek(week, 1))} />;

  if (isChild || !constraints || !weeks || !tasks || !members || constraints.work.days.length === 0) {
    const ready = !!constraints && constraints.work.days.length === 0;
    return (
      <Screen scroll={false} padded={false}>
        <TopBar title="Autres heures" onBack={() => goBack("/schedule")} />
        <View style={{ padding: gutter, gap: space.md }}>
          <Text size={13} tone="muted">
            {isChild ? "Demande à un parent de changer les heures de travail." : ready ? "Règle d'abord tes jours et tes heures de travail habituels dans « Mes horaires »." : "Chargement de tes horaires…"}
          </Text>
          {!isChild && ready ? <Button label="Ouvrir « Mes horaires »" variant="primary" onPress={() => router.replace("/schedule")} /> : null}
        </View>
      </Screen>
    );
  }
  // `key` : chaque semaine repart de ses propres heures.
  return <WeekForm key={week} week={week} nav={nav} work={constraints.work} saved={weeks.find((w) => w.mine && w.week === week)} tasks={tasks} members={members} />;
}

function WeekForm({ week, nav, work, saved, tasks, members }: { week: string; nav: React.ReactNode; work: WorkHours; saved: WorkWeek | undefined; tasks: Task[]; members: Member[] }) {
  const userName = useAuthStore((s) => s.user?.name);
  const save = useSaveWorkWeek();
  const [days, setDays] = useState<WorkDay[]>(() => weekDays(work, saved?.changes));
  const groups = workTaskGroups(tasks);
  const [picked, setPicked] = useState<string[]>(() => defaultGroups(groups, members, userName, saved?.taskIds));
  const changes = weekChanges(work, days);
  const when = weekInText(week);

  const setDay = (i: number, patch: Partial<WorkDay>) => setDays((all) => all.map((d, j) => (j === i ? { ...d, ...patch } : d)));

  async function send(input: { changes: typeof changes; taskIds: string[] } | null, done: string) {
    try {
      await save.mutateAsync({ week, input });
      toast(done);
      goBack("/schedule");
    } catch (e) {
      toast(errorText(e, "enregistrer les heures de cette semaine"));
    }
  }

  function onSave() {
    const same = days.findIndex((d) => d.on && d.start === d.end);
    if (same >= 0) return toast(`${WEEKDAYS_FULL[same]} : choisis une heure de fin différente de l'heure de début.`);
    if (changes.length === 0) {
      if (saved) return void send(null, "Horaires habituels remis.");
      return toast("Change au moins un jour avant d'enregistrer.");
    }
    const taskIds = groups.filter((g) => picked.includes(g.key)).flatMap((g) => g.tasks.map((t) => t.id));
    void send({ changes, taskIds }, "Heures enregistrées pour cette semaine-là.");
  }

  function onReset() {
    Alert.alert("Revenir aux horaires habituels ?", `Les heures spéciales (${when}) seront effacées.`, [
      { text: "Annuler", style: "cancel" },
      { text: "Effacer", style: "destructive", onPress: () => void send(null, "Horaires habituels remis.") },
    ]);
  }

  return (
    <Screen scroll={false} padded={false}>
      <TopBar title="Autres heures" onBack={() => goBack("/schedule")} save={{ onPress: onSave, loading: save.isPending, needsNetwork: true }} />
      <ScrollView contentContainerStyle={{ padding: gutter, gap: space.lg }} showsVerticalScrollIndicator={false}>
        {nav}
        <Text size={13} tone="muted">
          Change les jours qu'il faut. La semaine suivante, tes horaires habituels reviennent tout seuls ({workSummary(work)}).
        </Text>

        <Card style={{ gap: space.md }}>
          {days.map((d, i) => {
            const changed = changes.some((c) => c.day === i);
            return (
              <View key={i} style={{ gap: space.xs }}>
                <View style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "space-between" }}>
                  <Text size={13} weight="medium">
                    {WEEKDAYS_FULL[i]} {shortDate(dayOfWeek(week, i as Weekday))}
                  </Text>
                  {changed ? (
                    <Text size={12} tone="accent">
                      Modifié
                    </Text>
                  ) : null}
                </View>
                <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm, minHeight: 48 }}>
                  {d.on ? (
                    <>
                      <TimeField value={d.start} onChange={(start) => setDay(i, { start })} />
                      <Text tone="faint">→</Text>
                      <TimeField value={d.end} onChange={(end) => setDay(i, { end })} />
                    </>
                  ) : (
                    <Text size={13} tone="faint">
                      Pas de travail
                    </Text>
                  )}
                  <View style={{ flex: 1 }} />
                  <Chip label="Travail" selected={d.on} onPress={() => setDay(i, { on: !d.on })} size="sm" />
                </View>
                {d.on && d.end < d.start ? (
                  <Text size={12} tone="faint">
                    Finit le lendemain.
                  </Text>
                ) : null}
              </View>
            );
          })}
        </Card>

        <Card style={{ gap: space.sm }}>
          <Text heading weight="semibold" size={16}>
            Dans le Planning
          </Text>
          {groups.length === 0 ? (
            <Text size={13} tone="muted">
              Tu n'as pas de tâche Travail dans le Planning. Seul « Replanifier ma semaine » tiendra compte de ces heures.
            </Text>
          ) : (
            <>
              <Text size={13} tone="muted">
                Coche tes tâches Travail : elles suivront ces heures cette semaine-là.
              </Text>
              {groups.map((g) => {
                const names = g.memberIds.map((id) => members.find((m) => m.id === id)?.name).filter(Boolean).join(", ");
                const on = picked.includes(g.key);
                return (
                  <View key={g.key} style={{ gap: space.xs, alignItems: "flex-start" }}>
                    <Chip label={`${on ? "✓ " : ""}${g.title}${names ? ` · ${names}` : ""}`} selected={on} onPress={() => setPicked((p) => (on ? p.filter((k) => k !== g.key) : [...p, g.key]))} />
                    <Text size={12} tone="faint">
                      D'habitude : {[...new Set(g.tasks.map((t) => WEEKDAYS_SHORT[t.weekday]))].join(", ")}
                    </Text>
                  </View>
                );
              })}
            </>
          )}
        </Card>

        {saved ? <Button label="Revenir aux horaires habituels" variant="ghost" block needsNetwork onPress={onReset} /> : null}
      </ScrollView>
    </Screen>
  );
}
