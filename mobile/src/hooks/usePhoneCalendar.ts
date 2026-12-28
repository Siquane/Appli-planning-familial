import { useEffect } from "react";
import { AppState, Platform } from "react-native";
import { useQuery } from "@tanstack/react-query";
import { useIsChildAccount } from "../state/authStore";
import { useChildSpaceStore } from "../state/childSpaceStore";
import { usePhoneCalendarStore } from "../state/phoneCalendarStore";
import { addDays, dayKey, weekOfDay } from "../lib/appointments";
import { COPY_DAYS, eventsToCopy } from "../lib/phoneCalendar";
import { copyToPhone, readPhoneEvents } from "../lib/phoneCalendarSync";
import { queryClient } from "../lib/queryClient";
import { useMembers, useSchoolHolidays, useTasks, useWorkWeeks } from "./useApi";

/** Relié, sur le téléphone d'un parent, hors « Espace de Jules ». */
function usePhoneCalendarOn(): boolean {
  const on = usePhoneCalendarStore((s) => s.hydrated && s.on);
  const isChild = useIsChildAccount();
  const inChildSpace = useChildSpaceStore((s) => !!s.memberId);
  return Platform.OS !== "web" && on && !isChild && !inChildSpace;
}

/** Garde la copie du planning à jour dans le téléphone, tant que l'appli est ouverte. */
export function usePhoneCalendarSync() {
  const hydrate = usePhoneCalendarStore((s) => s.hydrate);
  const copy = usePhoneCalendarStore((s) => s.copy);
  const on = usePhoneCalendarOn();
  const { data: tasks } = useTasks();
  const { data: members } = useMembers();
  // Attendues avant de copier : sans elles, des tâches seraient écrites puis retirées.
  const { data: workWeeks, isPending: weeksPending } = useWorkWeeks();
  const { data: holidays, isPending: holidaysPending } = useSchoolHolidays();

  useEffect(() => {
    hydrate();
  }, [hydrate]);

  useEffect(() => {
    if (!on || !tasks || !members || weeksPending || holidaysPending) return;
    const sync = () => {
      const from = weekOfDay(dayKey(new Date()));
      const wanted = eventsToCopy(tasks, { members, workWeeks: workWeeks ?? [], holidays: holidays?.holidays ?? [], copy });
      // En arrière-plan : un échec se rattrape à la prochaine ouverture.
      copyToPhone(wanted, from, addDays(from, COPY_DAYS)).catch((e) => console.warn("Calendrier du téléphone :", e));
    };
    const timer = setTimeout(sync, 1000);
    // De retour dans l'appli : une nouvelle semaine a pu commencer, et le calendrier du téléphone changer.
    const sub = AppState.addEventListener("change", (state) => {
      if (state !== "active") return;
      sync();
      queryClient.invalidateQueries({ queryKey: ["phone-calendar"] });
    });
    return () => {
      clearTimeout(timer);
      sub.remove();
    };
  }, [on, copy, tasks, members, workWeeks, weeksPending, holidays, holidaysPending]);
}

/** Les événements du téléphone pour la semaine du lundi `week` (jamais envoyés au serveur). */
export function usePhoneEvents(week: string) {
  const on = usePhoneCalendarOn();
  const { data } = useQuery({ queryKey: ["phone-calendar", week], queryFn: () => readPhoneEvents(week), enabled: on, networkMode: "always" });
  return on ? (data ?? []) : [];
}
