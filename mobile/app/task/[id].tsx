import { Alert, ScrollView, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { Screen } from "../../src/components/Screen";
import { Text } from "../../src/components/Text";
import { Card } from "../../src/components/Card";
import { Tag } from "../../src/components/Tag";
import { TopBar } from "../../src/components/TopBar";
import { Avatar } from "../../src/components/Avatar";
import { CalendarIcon, ClockIcon, DeadlineIcon, PinIcon, StarIcon } from "../../src/components/icons";
import { appointmentDayLabel, appointmentEnd, datedKind, lastDay, shortDate, weekTitle } from "../../src/lib/appointments";
import { Button } from "../../src/components/Button";
import { isChild, starsLabel, weekKey } from "../../src/lib/stars";
import { errorText } from "../../src/lib/errors";
import { useClaimStar, useDeleteTask, useMembers, useStars, useTasks, useToggleStar, useWorkWeeks } from "../../src/hooks/useApi";
import { useToastStore } from "../../src/state/toastStore";
import { useAuthStore } from "../../src/state/authStore";
import { color, space, gutter } from "../../src/theme/tokens";
import { categoryColor, formatDuration, priorityLabel, WEEKDAYS_FULL } from "../../src/lib/weekdays";
import { changesSummary, realTask } from "../../src/lib/workWeeks";
import { seriesOf } from "../../src/lib/taskSeries";
import { reminderLabel, taskReminders } from "../../src/lib/taskReminders";
import { describeSchedule, type DayTimes } from "../../src/lib/dayTimes";

export default function TaskDetailScreen() {
  const params = useLocalSearchParams<{ id: string }>();
  // Un jour de travail ajouté pour une semaine ouvre la vraie tâche.
  const { id, weekday: addedDay } = realTask(params.id);
  const { data: workWeeks = [] } = useWorkWeeks();
  const { data: tasks = [] } = useTasks();
  const { data: members = [] } = useMembers();
  const deleteTask = useDeleteTask();
  const task = tasks.find((t) => t.id === id);
  const week = weekKey();
  const { data: starsState } = useStars(week);
  const toggleStar = useToggleStar();
  const user = useAuthStore((s) => s.user);
  const viewerIsChild = user?.familyRole === "child";
  const claimStar = useClaimStar();

  if (!task) {
    return (
      <Screen scroll={false}>
        <TopBar title="Tâche" onBack={() => router.back()} />
        <Text tone="muted" style={{ padding: gutter }}>
          Cette tâche n'existe plus.
        </Text>
      </Screen>
    );
  }

  // Un enfant ne modifie que les tâches où il est indiqué (le serveur le vérifie aussi).
  const canEdit = !viewerIsChild || (!!user?.childMemberId && task.memberIds.includes(user.childMemberId));
  const assigned = task.memberIds.map((mid) => members.find((m) => m.id === mid)).filter((m): m is NonNullable<typeof m> => !!m);

  // Rendez-vous sur plusieurs jours : début et fin à la place de la durée.
  const end = task.appointmentDate && !task.allDay && lastDay(task) !== task.appointmentDate ? appointmentEnd(task.appointmentDate, task.time, task.duration) : null;

  const siblings = seriesOf(tasks, task);
  const schedule: DayTimes = {};
  for (const t of siblings) schedule[t.weekday] ??= t.time;

  // Heures de travail différentes, cette semaine ou une prochaine, pour ce jour.
  const shownDay = addedDay ?? task.weekday;
  const special = workWeeks
    .filter((w) => w.week >= week && w.taskIds.includes(task.id))
    .map((w) => ({ week: w.week, changes: w.changes.filter((c) => c.day === shownDay) }))
    .filter((w) => w.changes.length > 0);
  const canChangeWeek = !viewerIsChild && task.category === "Travail" && !task.appointmentDate;

  async function remove(ids: string[]) {
    try {
      for (const tid of ids) await deleteTask.mutateAsync(tid);
      useToastStore.getState().show(ids.length > 1 ? "Tâches supprimées." : task?.isEvent ? "Événement supprimé." : "Tâche supprimée.");
      router.back();
    } catch (e) {
      useToastStore.getState().show(errorText(e, "supprimer la tâche"));
    }
  }

  function onDelete() {
    if (siblings.length > 1) {
      Alert.alert("Supprimer la tâche", `« ${task!.title} » a lieu ${siblings.length} fois par semaine.`, [
        { text: "Annuler", style: "cancel" },
        { text: `Le ${WEEKDAYS_FULL[task!.weekday].toLowerCase()} seulement`, onPress: () => remove([task!.id]) },
        { text: "Tous les jours", style: "destructive", onPress: () => remove(siblings.map((t) => t.id)) },
      ]);
      return;
    }
    Alert.alert(task!.isEvent ? "Supprimer l'événement" : "Supprimer la tâche", `Supprimer « ${task!.title} » ?`, [
      { text: "Annuler", style: "cancel" },
      { text: "Supprimer", style: "destructive", onPress: () => remove([task!.id]) },
    ]);
  }

  return (
    <Screen scroll={false} padded={false}>
      <TopBar
        title={task.title}
        onBack={() => router.back()}
        onDuplicate={() => router.push(`/task/new?duplicate=${task.id}`)}
        {...(canEdit ? { onEdit: () => router.push(`/task/new?edit=${task.id}`), onDelete } : {})}
      />
      <ScrollView contentContainerStyle={{ padding: gutter, gap: space.md }} showsVerticalScrollIndicator={false}>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
          <Tag label={task.category} tint={categoryColor(task.category)} />
          {task.priority === "high" && <Tag label={priorityLabel(task.priority)} variant="outline" />}
          {task.appointmentDate && <Tag label={datedKind(task)} variant="outline" />}
          {task.recurring && <Tag label="Récurrente" variant="neutral" />}
          {taskReminders(task).map((code) => (
            <Tag key={code} label={`Rappel ${reminderLabel(code).charAt(0).toLowerCase()}${reminderLabel(code).slice(1)}`} variant="neutral" />
          ))}
          {task.flexible && <Tag label="Flexible" variant="neutral" />}
        </View>

        <Card style={{ gap: space.sm }}>
          <Row
            icon={<CalendarIcon size={16} color={color.neutral400} />}
            label={task.appointmentDate ? `${WEEKDAYS_FULL[task.weekday]} ${shortDate(task.appointmentDate)} ${task.appointmentDate.slice(0, 4)}` : WEEKDAYS_FULL[task.weekday]}
          />
          {task.appointmentDate && task.location?.trim() ? <Row icon={<PinIcon size={16} color={color.neutral400} />} label={task.location.trim()} /> : null}
          {siblings.length > 1 && (
            <Text size={13} tone="muted">
              Tous les jours de cette tâche : {describeSchedule(schedule)}
            </Text>
          )}
          <Row icon={<ClockIcon size={16} color={color.neutral400} />} label={task.allDay ? (lastDay(task) !== task.appointmentDate ? `Toute la journée, jusqu'au ${appointmentDayLabel(lastDay(task))}` : "Toute la journée") : end ? `De ${task.time} jusqu'au ${appointmentDayLabel(end.day)} à ${end.time}` : `${task.time} · ${formatDuration(task.duration)}`} />
          {special.map((w) => (
            <Text key={w.week} size={13} tone="accent">
              {weekTitle(w.week)} : {changesSummary(w.changes)}
            </Text>
          ))}
          {task.deadlineWeekday !== null && (
            <Row icon={<DeadlineIcon size={16} color={color.neutral400} />} label={`Échéance : ${WEEKDAYS_FULL[task.deadlineWeekday]}`} />
          )}
        </Card>

        {canChangeWeek && <Button label="Changer mes heures une semaine" block onPress={() => router.push("/work-week")} />}

        {assigned.length > 0 && (
          <View style={{ gap: space.sm }}>
            <Text weight="medium" size={13} tone="muted">
              {task.isEvent ? "Pour" : "Assignée à"}
            </Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.md }}>
              {assigned.map((m) => (
                <View key={m.id} style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}>
                  <Avatar initials={m.initials} bg={m.tint === "neutral" ? color.neutral700 : color.accent800} fg={m.tint === "neutral" ? color.neutral100 : color.accent100} size={32} />
                  <Text size={15}>
                    {m.name}
                  </Text>
                </View>
              ))}
            </View>
          </View>
        )}

        {!task.isEvent && (task.stars ?? 1) > 0 && !viewerIsChild && assigned.some((m) => isChild(m)) && (
          <View style={{ gap: space.sm }}>
            <Text weight="medium" size={13} tone="muted">
              Étoiles cette semaine · {starsLabel(task.stars ?? 1)} par enfant
            </Text>
            {assigned
              .filter((m) => isChild(m))
              .map((m) => {
                const done = !!starsState?.completions.some((c) => c.taskId === task.id && c.memberId === m.id);
                return (
                  <Card key={m.id} row style={{ alignItems: "center", gap: space.sm }}>
                    <StarIcon size={18} color={done ? color.pillar3 : color.neutral600} />
                    <View style={{ flex: 1 }}>
                      <Text size={15}>{m.name}</Text>
                      {!done && starsState?.claims?.some((c) => c.taskId === task.id && c.memberId === m.id && c.status === "pending") ? (
                        <Text size={12} tone="accent">
                          {m.name} dit l'avoir fini
                        </Text>
                      ) : null}
                    </View>
                    <Button
                      label={done ? "Fait ✓" : "C'est fait"}
                      variant={done ? "secondary" : "primary"}
                      needsNetwork
                      loading={toggleStar.isPending && toggleStar.variables?.memberId === m.id}
                      onPress={() =>
                        toggleStar.mutate(
                          { taskId: task.id, memberId: m.id, week, done: !done },
                          {
                            onSuccess: () => useToastStore.getState().show(done ? `Étoiles retirées à ${m.name}.` : `+${task.stars ?? 1} ★ pour ${m.name} !`),
                            onError: (e) => useToastStore.getState().show(errorText(e, "enregistrer les étoiles")),
                          },
                        )
                      }
                    />
                  </Card>
                );
              })}
          </View>
        )}

        {!task.isEvent && (task.stars ?? 1) > 0 && viewerIsChild && assigned.some((m) => m.id === user?.childMemberId && isChild(m)) && (() => {
          const done = !!starsState?.completions.some((c) => c.taskId === task.id && c.memberId === user?.childMemberId);
          const claim = starsState?.claims?.find((c) => c.taskId === task.id && c.memberId === user?.childMemberId && c.week === week);
          return (
            <Card style={{ gap: space.sm }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}>
                <StarIcon size={18} color={done ? color.pillar3 : color.neutral600} />
                <Text size={15} weight="medium" style={{ flex: 1 }}>
                  {done ? `Validé : +${starsLabel(task.stars ?? 1)} cette semaine` : `${starsLabel(task.stars ?? 1)} à gagner`}
                </Text>
              </View>
              {done ? null : claim?.status === "pending" ? (
                <Text size={13} tone="muted">
                  C'est envoyé : ton parent va valider.
                </Text>
              ) : (
                <>
                  {claim?.status === "declined" ? (
                    <Text size={13} tone="muted">
                      Pas encore validé{claim.note ? ` : ${claim.note}` : "."}
                    </Text>
                  ) : null}
                  <Button
                    label="J'ai fini !"
                    variant="primary"
                    block
                    needsNetwork
                    loading={claimStar.isPending}
                    onPress={() =>
                      claimStar.mutate(
                        { taskId: task.id, week },
                        {
                          onSuccess: () => useToastStore.getState().show("C'est envoyé ! Ton parent va valider."),
                          onError: (e) => useToastStore.getState().show(errorText(e, "envoyer")),
                        },
                      )
                    }
                  />
                </>
              )}
            </Card>
          );
        })()}

        {task.notes ? (
          <View style={{ gap: space.sm }}>
            <Text weight="medium" size={13} tone="muted">
              Notes
            </Text>
            <Text size={15}>{task.notes}</Text>
          </View>
        ) : null}

        {task.synced && (
          <Text size={13} tone="faint">
            Synchronisée avec {task.externalProvider === "outlook" ? "Outlook" : task.externalProvider === "apple" ? "le calendrier du téléphone" : "Google Agenda"}
          </Text>
        )}
      </ScrollView>
    </Screen>
  );
}

function Row({ icon, label }: { icon: React.ReactNode; label: string }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}>
      {icon}
      <Text size={15}>{label}</Text>
    </View>
  );
}
