import { useEffect, useMemo, useState } from "react";
import { View, RefreshControl, ScrollView } from "react-native";
import { Chip } from "../../src/components/Chip";
import { usePlanningFilterStore } from "../../src/state/planningFilterStore";
import { TASK_CATEGORIES, filterByCategories, filterByMembers, filterRecurring, hiddenMessage, isCheckable, toggleMember } from "../../src/lib/planningFilter";
import { router } from "expo-router";
import { Screen } from "../../src/components/Screen";
import { Pressable } from "../../src/components/Touchable";
import { Text } from "../../src/components/Text";
import { Card } from "../../src/components/Card";
import { Button } from "../../src/components/Button";
import { WeekStrip } from "../../src/components/WeekStrip";
import { WeekNav } from "../../src/components/WeekNav";
import { TaskCard } from "../../src/components/TaskCard";
import { PhoneEventCard } from "../../src/components/PhoneEventCard";
import { usePhoneEvents } from "../../src/hooks/usePhoneCalendar";
import { phoneEventsOn } from "../../src/lib/phoneCalendar";
import { TabHeader } from "../../src/components/PageHeader";
import { MemberBubbles, NowLine, PlanningHero, starsLine } from "../../src/components/PlanningParts";
import { CervelleQuizCard } from "../../src/components/CervelleQuizCard";
import { SchoolHolidayCard } from "../../src/components/SchoolHolidayCard";
import { applyHolidayMode, isHoliday } from "../../src/lib/schoolHolidays";
import { applyWorkWeeks } from "../../src/lib/workWeeks";
import { Cascade, SlideIn, useDirection } from "../../src/components/motion";
import { ChevronRightIcon, ListIcon, ReshuffleIcon, GiftIcon, PartyIcon, SunIcon } from "../../src/components/icons";
import { shiftWeek, shortDate, tasksOn } from "../../src/lib/appointments";
import { useMeals, useMembers, useMonthlyBudget, useRecipes, useSchoolHolidays, useTaskDone, useTasks, useToggleTaskDone, useWorkWeeks } from "../../src/hooks/useApi";
import { cheerLine, memberColor, memberProgress, nextTask, nowLineIndex, starsToWin, untilLabel } from "../../src/lib/planningView";
import { nowTime, todayLines, todaySummary } from "../../src/lib/today";
import { currentMonth } from "../../src/lib/money";
import { dayKey } from "../../src/lib/appointments";
import { EmptyState } from "../../src/components/Playful";
import { useToastStore } from "../../src/state/toastStore";
import { errorText } from "../../src/lib/errors";
import { weekKey } from "../../src/lib/stars";
import { useAuthStore, useIsChildAccount } from "../../src/state/authStore";
import { color, space } from "../../src/theme/tokens";
import { dayOfWeek, progressLine, WEEKDAYS_FULL } from "../../src/lib/weekdays";
import { daysUntilBirthday } from "../../src/lib/notifications";
import { useRefresh } from "../../src/hooks/useRefresh";
import { useSelectedDay } from "../../src/hooks/useSelectedDay";
import { de } from "../../src/lib/elision";

const BIRTHDAY_LOOKAHEAD_DAYS = 7;

export default function HomeScreen() {
  const user = useAuthStore((s) => s.user);
  const isChild = useIsChildAccount();
  // 0 = cette semaine, 1 = la suivante, -1 = la précédente…
  const [weekOffset, setWeekOffset] = useState(0);
  const { today, selected, setSelected } = useSelectedDay(weekOffset === 0);
  // Le contenu du jour glisse du côté du jour choisi.
  const dayDir = useDirection(selected);
  const currentWeek = weekKey();
  const week = shiftWeek(currentWeek, weekOffset);
  const isCurrentWeek = weekOffset === 0;
  const { data: tasks = [], isLoading } = useTasks();
  const refresh = useRefresh();
  const { data: members = [] } = useMembers();

  // Semaine type (chaque semaine) + rendez-vous datés de cette semaine.
  // Filtre par membre (gardé sur ce téléphone) : ses tâches + celles de toute la famille,
  // et par catégorie ; les deux se combinent.
  const filterIds = usePlanningFilterStore((s) => s.memberIds);
  const setFilterIds = usePlanningFilterStore((s) => s.setMemberIds);
  const filterCategories = usePlanningFilterStore((s) => s.categories);
  const setFilterCategories = usePlanningFilterStore((s) => s.setCategories);
  const activeCategories = filterCategories.filter((c) => (TASK_CATEGORIES as string[]).includes(c));
  const hideRecurring = usePlanningFilterStore((s) => s.hideRecurring);
  const setHideRecurring = usePlanningFilterStore((s) => s.setHideRecurring);
  // Ce qui vient d'être enregistré mais que le filtre cache.
  const hidden = usePlanningFilterStore((s) => s.hidden);
  const dismissHidden = usePlanningFilterStore((s) => s.dismissHidden);
  const showAll = usePlanningFilterStore((s) => s.showAll);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const filtersShown = filtersOpen || activeCategories.length > 0 || hideRecurring;
  const filterLabel = [...activeCategories, ...(hideRecurring ? ["sans récurrentes"] : [])].join(", ");
  const hydrateFilter = usePlanningFilterStore((s) => s.hydrate);
  useEffect(() => {
    hydrateFilter();
  }, [hydrateFilter]);
  const memberIdsAll = useMemo(() => members.map((m) => m.id), [members]);
  // Une personne à la fois : sa bulle montre son planning, « Tous » celui de la famille.
  const selectedMemberId = filterIds.find((id) => memberIdsAll.includes(id)) ?? null;
  const selectedIndex = members.findIndex((m) => m.id === selectedMemberId);
  const selectedMember = selectedIndex >= 0 ? members[selectedIndex] : null;
  // Jour de vacances scolaires : tâches suspendues retirées, horaires décalés appliqués.
  const { data: schoolHolidays } = useSchoolHolidays();
  const holidayDay = isHoliday(schoolHolidays?.holidays ?? [], dayOfWeek(week, selected));
  // Heures de travail différentes cette semaine-là (« Une semaine différente »).
  const { data: workWeeks } = useWorkWeeks();
  const categoryTasks = useMemo(() => {
    const onDay = tasksOn(applyWorkWeeks(tasks, workWeeks ?? [], week), selected, week);
    return filterRecurring(filterByCategories(holidayDay ? applyHolidayMode(onDay) : onDay, filterCategories), hideRecurring);
  }, [tasks, workWeeks, selected, week, filterCategories, hideRecurring, holidayDay]);
  const dayTasks = useMemo(
    () => filterByMembers(categoryTasks, selectedMemberId ? [selectedMemberId] : [], memberIdsAll),
    [categoryTasks, selectedMemberId, memberIdsAll],
  );

  function goToWeek(offset: number) {
    setWeekOffset(offset);
    if (offset === 0) setSelected(today);
  }

  // Coches « fait » de la semaine affichée.
  const day = dayOfWeek(week, selected);
  const { data: doneMarks = [] } = useTaskDone(week);
  const toggleDone = useToggleTaskDone(week);
  const doneIds = useMemo(() => new Set(doneMarks.filter((m) => m.day === day).map((m) => m.taskId)), [doneMarks, day]);
  // École et Travail ne se cochent pas : l'anneau ne compte que le reste.
  const checkable = useMemo(() => dayTasks.filter(isCheckable), [dayTasks]);
  const doneCount = checkable.filter((t) => doneIds.has(t.id)).length;
  const progress = progressLine(doneCount, checkable.length);
  const familyCheckable = categoryTasks.filter(isCheckable);
  const familyDone = familyCheckable.filter((t) => doneIds.has(t.id)).length;

  // L'heure avance toute seule : trait « maintenant » et prochaine tâche.
  const [now, setNow] = useState(nowTime());
  useEffect(() => {
    const id = setInterval(() => setNow(nowTime()), 30_000);
    return () => clearInterval(id);
  }, []);
  const isToday = isCurrentWeek && selected === today;
  const next = isToday ? nextTask(dayTasks, doneIds, now) : null;
  // Calendrier du téléphone : avec les tâches de « Tous », sans filtre (ces rendez-vous n'ont ni membre ni catégorie).
  const phoneEvents = usePhoneEvents(week);
  const phoneToday = useMemo(
    () => (selectedMember || activeCategories.length > 0 ? [] : phoneEventsOn(phoneEvents, day, dayTasks)),
    [phoneEvents, day, dayTasks, selectedMember, activeCategories.length],
  );
  // `sort` garde l'ordre à heure égale : la tâche d'abord.
  const rows = [...dayTasks.map((task) => ({ time: task.time, task, event: null })), ...phoneToday.map((event) => ({ time: event.time, task: null, event }))].sort((a, b) => a.time.localeCompare(b.time));
  const nowAt = isToday ? nowLineIndex(rows, now) : -1;

  // Carte du haut : repas du soir et budget pour la famille ; encouragement et étoiles pour une personne.
  const { data: meals = [] } = useMeals();
  const { data: recipes = [] } = useRecipes();
  const { data: budget } = useMonthlyBudget(currentMonth());
  const lines = todayLines(todaySummary(today, now, tasks, meals, recipes, budget, dayKey(new Date())));
  const firstName = user?.name?.trim().split(" ")[0];
  const lowerFirst = (t: string) => t.charAt(0).toLowerCase() + t.slice(1);
  const hero = selectedMember
    ? {
        done: doneCount,
        total: checkable.length,
        tint: memberColor(selectedIndex),
        title: cheerLine(selectedMember.name, doneCount, checkable.length),
        lines: checkable.some((t) => t.stars > 0)
          ? [
              {
                kind: "stars" as const,
                text: starsLine(starsToWin(checkable, doneIds), isToday),
              },
            ]
          : [{ kind: "plain" as const, text: progress.detail }],
      }
    : {
        done: familyDone,
        total: familyCheckable.length,
        tint: undefined,
        title: `${firstName ? `Salut ${firstName}` : "Salut"}, ${lowerFirst(progressLine(familyDone, familyCheckable.length).title)}`,
        lines: [
          {
            kind: "meal" as const,
            text: lines.dinner,
            onPress: () => router.push("/repas"),
          },
          {
            kind: "budget" as const,
            text: lines.budget,
            danger: lines.overBudget,
            onPress: () => router.push("/budget?tab=budget"),
          },
        ],
      };

  function onToggle(taskId: string) {
    const done = !doneIds.has(taskId);
    // Dernière tâche du jour cochée : petite célébration.
    if (done && doneCount + 1 === checkable.length)
      useToastStore
        .getState()
        .show(!isToday ? "Tout est fait pour ce jour-là, bravo !" : selectedMember ? `Tout est fait pour aujourd'hui, bravo ${selectedMember.name} !` : "Tout est fait pour aujourd'hui, bravo la famille !", "party");
    toggleDone.mutate(
      { taskId, day, done },
      {
        onError: (e) => useToastStore.getState().show(errorText(e, "enregistrer la tâche")),
      },
    );
  }

  // Les tâches déjà faites cette semaine ne se replanifient plus (le serveur les écarte aussi).
  const flexibleCount = tasks.filter((t) => t.flexible && !(isCurrentWeek && doneMarks.some((m) => m.taskId === t.id))).length;

  const upcomingBirthday = useMemo(() => {
    return members
      .filter((m) => m.birthday)
      .map((m) => ({ member: m, days: daysUntilBirthday(m.birthday!) }))
      .filter((b) => b.days <= BIRTHDAY_LOOKAHEAD_DAYS)
      .sort((a, b) => a.days - b.days)[0];
  }, [members]);

  return (
    <Screen
      techGrid
      edges={["top"]}
      style={{ gap: space.xl }}
      refreshControl={<RefreshControl {...refresh} tintColor={color.accent} />}
    >
      <TabHeader title="Planning" />

      {hidden && (
        <Card style={{ gap: space.sm, borderWidth: 1, borderColor: color.accent }}>
          <Text size={14} accessibilityLiveRegion="polite">
            {hiddenMessage(hidden)}
          </Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
            <Button
              label="Enlever le filtre"
              onPress={() => {
                showAll();
                setFiltersOpen(false);
              }}
            />
            <Button label="Garder le filtre" variant="ghost" onPress={dismissHidden} />
          </View>
        </Card>
      )}

      {/* Un seul compteur : le grand anneau est « toute la famille », les bulles centrées sous la carte sont chaque personne. */}
      <View style={{ gap: space.sm }}>
        <PlanningHero {...hero} onRingPress={selectedMember ? () => setFilterIds([]) : undefined} />
        {members.length > 1 && (
          <MemberBubbles
            bubbles={members.map((m, i) => ({
              id: m.id,
              label: m.name,
              initial: m.name.trim().charAt(0).toUpperCase(),
              tint: memberColor(i),
              ...memberProgress(categoryTasks, m.id, doneIds),
            }))}
            selectedId={selectedMemberId}
            onSelect={(id) => setFilterIds(id ? [id] : [])}
          />
        )}
      </View>

      {upcomingBirthday && (
        <Card row style={{ alignItems: "center", backgroundColor: color.accent900 }}>
          {upcomingBirthday.days === 0 ? <PartyIcon size={18} color={color.accent200} /> : <GiftIcon size={16} color={color.accent200} />}
          <Text size={13} style={{ flex: 1, marginLeft: space.sm }}>
            {upcomingBirthday.days === 0
              ? `C'est l'anniversaire ${de(upcomingBirthday.member.name)} aujourd'hui !`
              : `Anniversaire ${de(upcomingBirthday.member.name)} dans ${upcomingBirthday.days} jour${upcomingBirthday.days > 1 ? "s" : ""}`}
          </Text>
          <Button label="Voir" variant="ghost" onPress={() => router.push("/birthdays")} />
        </Card>
      )}

      <CervelleQuizCard />

      <View style={{ gap: space.sm }}>
        <WeekNav week={week} current={currentWeek} onPrev={() => goToWeek(weekOffset - 1)} onNext={() => goToWeek(weekOffset + 1)} />
        <WeekStrip selected={selected} onSelect={setSelected} today={isCurrentWeek ? today : null} week={week} />
        {!isCurrentWeek && (
          <Pressable onPress={() => goToWeek(0)} accessibilityRole="button" style={{ alignSelf: "center", paddingVertical: space.xs }}>
            <Text size={13} tone="accent">
              Revenir à cette semaine
            </Text>
          </Pressable>
        )}
      </View>

      <SlideIn k={`${week}-${selected}`} direction={dayDir} style={{ gap: space.sm }}>
        <View
          style={{
            flexDirection: "row",
            alignItems: "baseline",
            justifyContent: "space-between",
          }}
        >
          <Text heading weight="semibold" size={16}>
            {selectedMember && !isChild ? `${WEEKDAYS_FULL[selected]} ${de(selectedMember.name)}` : `${WEEKDAYS_FULL[selected]} ${shortDate(day)}`}
          </Text>
          <View
            style={{
              flexDirection: "row",
              alignItems: "baseline",
              gap: space.sm,
            }}
          >
            {dayTasks.length > 0 && (
              <Text size={12} tone="faint">
                {dayTasks.length} tâche{dayTasks.length > 1 ? "s" : ""}
              </Text>
            )}
            {/* Les catégories restent repliées derrière « Filtrer » : les tâches remontent dans l'écran. */}
            <Pressable
              onPress={() => setFiltersOpen(!filtersShown)}
              hitSlop={12}
              accessibilityRole="button"
              accessibilityState={{ expanded: filtersShown }}
              accessibilityLabel={filterLabel ? `Filtrer le planning, ${filterLabel}` : "Filtrer le planning"}
            >
              <Text size={13} weight="medium" tone="accent">
                {filterLabel ? `Filtre : ${filterLabel}` : "Filtrer"}
              </Text>
            </Pressable>
          </View>
        </View>
        {filtersShown && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.xs }}>
            <Chip label="Toutes" selected={activeCategories.length === 0} onPress={() => setFilterCategories([])} size="sm" />
            {TASK_CATEGORIES.map((c) => (
              <Chip
                key={c}
                label={c}
                selected={activeCategories.includes(c)}
                onPress={() => setFilterCategories(toggleMember(activeCategories, c, TASK_CATEGORIES))}
                size="sm"
              />
            ))}
            <Chip label="Masquer les récurrentes" selected={hideRecurring} onPress={() => setHideRecurring(!hideRecurring)} size="sm" />
          </ScrollView>
        )}
        <SchoolHolidayCard day={day} canEdit={!isChild} part="banner" />
        {!isLoading && rows.length === 0 && (
          <Card>
            <EmptyState
              title="Journée libre"
              detail={
                hideRecurring
                  ? "Rien d'autre que tes tâches récurrentes ce jour-là. Pour les revoir, touche « Filtrer »."
                  : "Rien de prévu ce jour-là. Profites-en, ou ajoute une tâche avec le « + »."
              }
            />
          </Card>
        )}
        {rows.map(({ task, event }, i) => (
          <Cascade key={task ? task.id : event!.key} index={i} style={{ gap: space.sm }}>
            {i === nowAt && <NowLine time={now} />}
            {event ? <PhoneEventCard event={event} /> : <TaskCard
              task={task}
              members={members}
              done={doneIds.has(task.id)}
              onToggleDone={() => onToggle(task.id)}
              soon={next?.id === task.id ? untilLabel(task.time, now) : undefined}
              showStars={!!selectedMember}
            />}
          </Cascade>
        ))}
        {nowAt === rows.length && rows.length > 0 && <NowLine time={now} />}
        <SchoolHolidayCard day={day} canEdit={!isChild} part="setup" />
      </SlideIn>

      <Pressable onPress={() => router.push("/tasks")} accessibilityRole="button">
        <Card row style={{ alignItems: "center" }}>
          <ListIcon size={16} color={color.accent400} />
          <Text size={15} weight="medium" style={{ flex: 1, marginLeft: space.sm }}>
            Toutes les tâches
          </Text>
          <Text size={12} tone="faint" style={{ marginRight: space.sm }}>
            {tasks.length}
          </Text>
          <ChevronRightIcon size={14} color={color.neutral500} />
        </Card>
      </Pressable>

      {!isChild ? (
        <Pressable onPress={() => router.push("/sorties")} accessibilityRole="button">
          <Card row style={{ alignItems: "center" }}>
            <SunIcon size={16} color={color.amber} />
            <View style={{ flex: 1, marginLeft: space.sm, gap: 2 }}>
              <Text size={15} weight="medium">
                Sorties & idées
              </Text>
              <Text size={12} tone="faint">
                Que faire ce week-end ?
              </Text>
            </View>
            <ChevronRightIcon size={14} color={color.neutral500} />
          </Card>
        </Pressable>
      ) : null}

      {/* Discret, sous la liste : un simple lien vers « Replanifier ». */}
      {flexibleCount > 0 && user?.familyRole !== "child" && (
        <Pressable
          onPress={() => router.push("/replan")}
          accessibilityRole="button"
          accessibilityLabel="Replanifier les tâches flexibles"
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "center",
            gap: space.xs,
            paddingVertical: space.sm,
          }}
        >
          <ReshuffleIcon size={14} color={color.neutral500} />
          <Text size={13} tone="faint">
            {flexibleCount} tâche{flexibleCount > 1 ? "s" : ""} flexible
            {flexibleCount > 1 ? "s" : ""} ·{" "}
          </Text>
          <Text size={13} tone="accent">
            Replanifier
          </Text>
        </Pressable>
      )}
    </Screen>
  );
}
