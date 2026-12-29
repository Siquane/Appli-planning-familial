import { useEffect, useRef, useState, type ReactNode } from "react";
import { Switch, View } from "react-native";
import { Pressable } from "../components/Touchable";
import { KeyboardScrollView } from "../components/KeyboardScrollView";
import { Screen } from "../components/Screen";
import { Text } from "../components/Text";
import { TextField } from "../components/TextField";
import { TimeField } from "../components/TimeField";
import { DateField } from "../components/DateField";
import { Chip } from "../components/Chip";
import { Button } from "../components/Button";
import { TopBar } from "../components/TopBar";
import { useCreateTask, useMembers, useUpdateTask } from "../hooks/useApi";
import { usePlanningFilterStore } from "../state/planningFilterStore";
import { useToastStore } from "../state/toastStore";
import { ReminderPicker } from "../components/ReminderPicker";
import { durationLabel, fitsAllDay, taskReminders } from "../lib/taskReminders";
import { addDays, appointmentDayLabel, appointmentEnd, dayKey, lastDay, MAX_APPOINTMENT_MINUTES, minutesBetween, parseDay, weekdayOfDay, wholeDaysBetween } from "../lib/appointments";
import { DURATIONS, MIN_DURATION } from "../lib/duration";
import { formatDuration } from "../lib/weekdays";
import { errorText } from "../lib/errors";
import { goBack } from "../lib/navigation";
import { color, space, gutter } from "../theme/tokens";
import type { Category, Task } from "../api/types";

const CATEGORIES: Category[] = ["École", "Travail", "Maison", "Santé", "Loisirs", "Sport"];

interface Props {
  /** Événement : du … au …, « Toute la journée » par défaut, ne se coche pas. */
  event?: boolean;
  /** Rendez-vous modifié, ou recopié (« Dupliquer »). */
  existing?: Task;
  source?: Task;
  prefillTitle?: string;
  prefillMember?: string;
  /** Choix Tâche / Rendez-vous / Événement, affiché en haut à la création. */
  kindSwitch?: ReactNode;
}

// Rendez-vous : une date précise (il n'apparaît que dans sa semaine), une
// heure, une durée ou une fin (même plusieurs jours après), un lieu et un rappel au choix. Pas de priorité ni de « flexible ».
export function AppointmentForm({ event = false, existing, source, prefillTitle, prefillMember, kindSwitch }: Props) {
  const { data: members = [] } = useMembers();
  const createTask = useCreateTask();
  const updateTask = useUpdateTask();

  const [title, setTitle] = useState(prefillTitle ?? "");
  const [date, setDate] = useState<Date | null>(null);
  const [time, setTime] = useState("09:00");
  const [preset, setPreset] = useState(30);
  // « Personnaliser » : date et heure de fin, le même jour ou plusieurs jours après.
  const [custom, setCustom] = useState(false);
  const [endDate, setEndDate] = useState<Date | null>(null);
  const [endTime, setEndTime] = useState("10:00");
  const [allDay, setAllDay] = useState(true);
  const [location, setLocation] = useState("");
  const [category, setCategory] = useState<Category | null>(null);
  const [memberIds, setMemberIds] = useState<string[]>(prefillMember ? [prefillMember] : []);
  const [reminders, setReminders] = useState<string[]>([]);
  const [notes, setNotes] = useState("");

  // Rempli une seule fois : un rafraîchissement ne doit pas effacer la saisie.
  const loaded = useRef(false);
  const from = existing ?? source;
  useEffect(() => {
    if (!from || loaded.current) return;
    loaded.current = true;
    setTitle(from.title);
    setDate(from.appointmentDate ? parseDay(from.appointmentDate) : null);
    setAllDay(!!from.allDay);
    if (from.allDay) {
      // Heures laissées à 9 h – 10 h, au cas où on décoche « Toute la journée ».
      if (from.appointmentDate) setEndDate(parseDay(lastDay(from)));
      setLocation(from.location ?? "");
      setCategory(from.category);
      setMemberIds(from.memberIds);
      setReminders(taskReminders(from));
      setNotes(from.notes);
      return;
    }
    setTime(from.time);
    if (!event && DURATIONS.includes(from.duration)) setPreset(from.duration);
    else {
      setCustom(true);
      if (from.appointmentDate) {
        const end = appointmentEnd(from.appointmentDate, from.time, from.duration);
        setEndDate(parseDay(end.day));
        setEndTime(end.time);
      }
    }
    setLocation(from.location ?? "");
    setCategory(from.category);
    setMemberIds(from.memberIds);
    setReminders(taskReminders(from));
    setNotes(from.notes);
  }, [from]);

  // Un événement a toujours une fin choisie ; un rendez-vous, seulement avec « Personnaliser ».
  const free = event || custom;
  const wholeDay = event && allDay;
  const shownCategory = category ?? (event ? "Loisirs" : "Santé");

  /** La date de fin suit la date de début : décaler un séjour garde sa longueur. */
  function changeDate(next: Date) {
    if (free && date && endDate) {
      const shift = minutesBetween({ day: dayKey(date), time: "00:00" }, { day: dayKey(next), time: "00:00" }) / 1440;
      setEndDate(parseDay(addDays(dayKey(endDate), shift)));
    } else if (free && (!endDate || dayKey(endDate) < dayKey(next))) {
      setEndDate(next);
    }
    setDate(next);
  }

  /** Part de la durée déjà choisie, qu'il n'y a plus qu'à ajuster. */
  function openCustom() {
    if (custom) return;
    const end = appointmentEnd(dayKey(date ?? new Date()), time, preset);
    setEndDate(date ? parseDay(end.day) : null);
    setEndTime(end.time);
    setCustom(true);
  }

  // Fin pas encore choisie : le jour même.
  const last = endDate ?? (event ? date : null);
  const customMinutes = !date || !last ? null : wholeDay ? wholeDaysBetween(dayKey(date), dayKey(last)) : minutesBetween({ day: dayKey(date), time }, { day: dayKey(last), time: endTime });
  const duration = free ? customMinutes : preset;
  const tooShort = free && customMinutes !== null && customMinutes < MIN_DURATION;
  const tooLong = free && customMinutes !== null && customMinutes > MAX_APPOINTMENT_MINUTES;

  const missing: string[] = [];
  if (!title.trim()) missing.push("un titre");
  if (!date) missing.push("une date");
  if (!wholeDay && !/^\d{2}:\d{2}$/.test(time)) missing.push("une heure");
  if (free && date && !last) missing.push("une date de fin");
  if (tooShort) missing.push("une fin après le début");
  if (tooLong) missing.push("une fin plus proche");
  const isValid = missing.length === 0;
  const saving = createTask.isPending || updateTask.isPending;

  function toggleMember(id: string) {
    setMemberIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  async function onSave() {
    if (!isValid || !date || duration === null) return;
    const day = dayKey(date);
    const data = {
      title: title.trim(),
      category: shownCategory,
      weekday: weekdayOfDay(day),
      time: wholeDay ? "00:00" : time,
      duration,
      appointmentDate: day,
      isEvent: event,
      allDay: wholeDay,
      location: location.trim(),
      reminders: wholeDay ? reminders.filter(fitsAllDay) : reminders,
      memberIds,
      notes,
      recurring: false,
      flexible: false,
    };
    try {
      if (existing) await updateTask.mutateAsync({ id: existing.id, data });
      else await createTask.mutateAsync(data);
      useToastStore.getState().show(`${event ? "Événement" : "Rendez-vous"} ${existing ? "modifié" : "ajouté"} : ${appointmentDayLabel(day)}${wholeDay ? "" : ` à ${time}`}.`);
      void usePlanningFilterStore.getState().checkHidden(data, members);
      goBack();
    } catch (e) {
      useToastStore.getState().show(errorText(e, event ? "enregistrer l'événement" : "enregistrer le rendez-vous"));
    }
  }

  const endHint = tooShort || tooLong ? (
      <Text size={12} tone="danger" accessibilityLiveRegion="polite">
        {tooShort ? "La fin doit être après le début." : "62 jours au plus : choisis une fin plus proche."}
      </Text>
    ) : (
      <Text size={12} tone="faint">
        {customMinutes !== null ? `Dure ${durationLabel(customMinutes)}. ` : ""}Sur plusieurs jours, il s'affiche chaque jour du planning.
      </Text>
    );
  const the = event ? "l'événement" : "le rendez-vous";

  return (
    <Screen scroll={false} padded={false}>
      <TopBar
        // Titre court : il reste entier à côté d'« Enregistrer ».
        title={existing ? "Modifier" : source ? "Dupliquer" : event ? "Événement" : "Rendez-vous"}
        onBack={() => goBack()}
        save={{ onPress: onSave, disabled: !isValid, loading: saving }}
      />
      <KeyboardScrollView contentContainerStyle={{ padding: gutter, gap: space.section }} showsVerticalScrollIndicator={false}>
        {kindSwitch}

        <TextField label="Titre" value={title} onChangeText={setTitle} placeholder={event ? "Ex. Anniversaire, week-end…" : "Ex. Dentiste"} />

        {event ? (
          <View style={{ gap: space.md }}>
            <Pressable
              onPress={() => setAllDay((v) => !v)}
              accessibilityRole="switch"
              accessibilityLabel="Toute la journée"
              accessibilityState={{ checked: allDay }}
              hitSlop={4}
              style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}
            >
              <View style={{ flex: 1 }}>
                <Text size={15}>Toute la journée</Text>
                <Text size={12} tone="faint">
                  Désactive pour donner une heure de début et de fin.
                </Text>
              </View>
              <Switch
                value={allDay}
                onValueChange={setAllDay}
                trackColor={{ false: color.neutral700, true: color.accent700 }}
                thumbColor={allDay ? color.accent300 : color.neutral300}
              />
            </Pressable>
            <View style={{ flexDirection: "row", gap: space.md, alignItems: "flex-start" }}>
              <View style={{ flex: 1 }}>
                <DateField block label={wholeDay ? "Du" : "Début"} placeholder="Choisir" value={date} onChange={changeDate} future />
              </View>
              <View style={{ flex: 1 }}>
                {wholeDay ? (
                  <DateField block label="Au" placeholder="Choisir" value={last} onChange={setEndDate} future min={date ?? undefined} />
                ) : (
                  <TimeField block label="Heure de début" value={time} onChange={setTime} />
                )}
              </View>
            </View>
            {!wholeDay && (
              <View style={{ flexDirection: "row", gap: space.md, alignItems: "flex-start" }}>
                <View style={{ flex: 1 }}>
                  <DateField block label="Fin" placeholder="Choisir" value={last} onChange={setEndDate} future min={date ?? undefined} />
                </View>
                <View style={{ flex: 1 }}>
                  <TimeField block label="Heure de fin" value={endTime} onChange={setEndTime} />
                </View>
              </View>
            )}
            {endHint}
          </View>
        ) : (
          <>
            <View style={{ flexDirection: "row", gap: space.md, alignItems: "flex-start" }}>
              <View style={{ flex: 1 }}>
                <DateField block label="Date" placeholder="Choisir" value={date} onChange={changeDate} future />
              </View>
              <View style={{ flex: 1 }}>
                <TimeField block label="Heure" value={time} onChange={setTime} />
              </View>
            </View>

            <View style={{ gap: space.sm }}>
              <Text size={13} tone="muted">
                Durée
              </Text>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.xs }}>
                {DURATIONS.map((d) => (
                  <Chip
                    key={d}
                    label={formatDuration(d)}
                    selected={!custom && preset === d}
                    onPress={() => {
                      setPreset(d);
                      setCustom(false);
                    }}
                    size="sm"
                    mono
                  />
                ))}
                <Chip label="Personnaliser" selected={custom} onPress={openCustom} size="sm" />
              </View>
              {custom && (
                <>
                  <View style={{ flexDirection: "row", gap: space.md, alignItems: "flex-start", marginTop: space.sm }}>
                    <View style={{ flex: 1 }}>
                      <DateField block label="Date de fin" placeholder="Choisir" value={endDate} onChange={setEndDate} future min={date ?? undefined} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <TimeField block label="Heure de fin" value={endTime} onChange={setEndTime} />
                    </View>
                  </View>
                  {endHint}
                </>
              )}
            </View>
          </>
        )}

        <TextField label="Lieu (facultatif)" value={location} onChangeText={setLocation} placeholder={event ? "Ex. Chez Mamie" : "Ex. Cabinet du Dr Martin"} maxLength={200} />

        <View style={{ gap: space.sm }}>
          <Text size={13} tone="muted">
            Catégorie
          </Text>
          <View style={{ flexDirection: "row", gap: space.xs }}>
            {CATEGORIES.map((c) => (
              <Chip key={c} label={c} selected={shownCategory === c} onPress={() => setCategory(c)} size="sm" fill />
            ))}
          </View>
        </View>

        {members.length > 0 && (
          <View style={{ gap: space.sm }}>
            <Text size={13} tone="muted">
              Pour qui ?
            </Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
              {members.map((m) => (
                <Chip key={m.id} label={m.name} selected={memberIds.includes(m.id)} onPress={() => toggleMember(m.id)} size="sm" />
              ))}
            </View>
          </View>
        )}

        <ReminderPicker value={wholeDay ? reminders.filter(fitsAllDay) : reminders} onChange={setReminders} allDay={wholeDay} />
        <Text size={12} tone="faint">
          Il apparaît aussi dans le récap du matin du jour J, s'il est activé.
        </Text>

        <TextField label="Notes" value={notes} onChangeText={setNotes} multiline placeholder={event ? "Cadeau, choses à emporter…" : "Papiers à apporter, code de la porte…"} />

        {!isValid && (
          <Text tone="muted" size={13} center>
            Pour {existing ? "enregistrer" : `ajouter ${the}`}, il manque : {missing.join(", ")}.
          </Text>
        )}

        <Button label={existing ? "Enregistrer" : `Ajouter ${the}`} variant="primary" block onPress={onSave} disabled={!isValid} loading={saving} />
      </KeyboardScrollView>
    </Screen>
  );
}
