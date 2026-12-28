import { useEffect, useRef, useState, type ReactNode } from "react";
import { View } from "react-native";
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
import { durationLabel, taskReminders } from "../lib/taskReminders";
import { addDays, appointmentDayLabel, appointmentEnd, dayKey, MAX_APPOINTMENT_MINUTES, minutesBetween, parseDay, weekdayOfDay } from "../lib/appointments";
import { DURATIONS, MIN_DURATION } from "../lib/duration";
import { formatDuration } from "../lib/weekdays";
import { errorText } from "../lib/errors";
import { goBack } from "../lib/navigation";
import { space, gutter } from "../theme/tokens";
import type { Category, Task } from "../api/types";

const CATEGORIES: Category[] = ["École", "Travail", "Maison", "Santé", "Loisirs", "Sport"];

interface Props {
  /** Rendez-vous modifié, ou recopié (« Dupliquer »). */
  existing?: Task;
  source?: Task;
  prefillTitle?: string;
  prefillMember?: string;
  /** Choix Tâche / Rendez-vous, affiché en haut à la création. */
  kindSwitch?: ReactNode;
}

// Rendez-vous : une date précise (il n'apparaît que dans sa semaine), une
// heure, une durée ou une fin (même plusieurs jours après), un lieu et un rappel au choix. Pas de priorité ni de « flexible ».
export function AppointmentForm({ existing, source, prefillTitle, prefillMember, kindSwitch }: Props) {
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
  const [location, setLocation] = useState("");
  const [category, setCategory] = useState<Category>("Santé");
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
    setTime(from.time);
    if (DURATIONS.includes(from.duration)) setPreset(from.duration);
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

  /** La date de fin suit la date de début : décaler un séjour garde sa longueur. */
  function changeDate(next: Date) {
    if (custom && date && endDate) {
      const shift = minutesBetween({ day: dayKey(date), time: "00:00" }, { day: dayKey(next), time: "00:00" }) / 1440;
      setEndDate(parseDay(addDays(dayKey(endDate), shift)));
    } else if (custom && (!endDate || dayKey(endDate) < dayKey(next))) {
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

  const customMinutes = date && endDate ? minutesBetween({ day: dayKey(date), time }, { day: dayKey(endDate), time: endTime }) : null;
  const duration = custom ? customMinutes : preset;
  const tooShort = custom && customMinutes !== null && customMinutes < MIN_DURATION;
  const tooLong = custom && customMinutes !== null && customMinutes > MAX_APPOINTMENT_MINUTES;

  const missing: string[] = [];
  if (!title.trim()) missing.push("un titre");
  if (!date) missing.push("une date");
  if (!/^\d{2}:\d{2}$/.test(time)) missing.push("une heure");
  if (custom && !endDate) missing.push("une date de fin");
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
      category,
      weekday: weekdayOfDay(day),
      time,
      duration,
      appointmentDate: day,
      location: location.trim(),
      reminders,
      memberIds,
      notes,
      recurring: false,
      flexible: false,
    };
    try {
      if (existing) await updateTask.mutateAsync({ id: existing.id, data });
      else await createTask.mutateAsync(data);
      useToastStore.getState().show(`${existing ? "Rendez-vous modifié" : "Rendez-vous ajouté"} : ${appointmentDayLabel(day)} à ${time}.`);
      void usePlanningFilterStore.getState().checkHidden(data, members);
      goBack();
    } catch (e) {
      useToastStore.getState().show(errorText(e, "enregistrer le rendez-vous"));
    }
  }

  return (
    <Screen scroll={false} padded={false}>
      <TopBar
        title={existing ? "Modifier le rendez-vous" : source ? "Dupliquer le rendez-vous" : "Nouveau rendez-vous"}
        onBack={() => goBack()}
        save={{ onPress: onSave, disabled: !isValid, loading: saving }}
      />
      <KeyboardScrollView contentContainerStyle={{ padding: gutter, gap: space.section }} showsVerticalScrollIndicator={false}>
        {kindSwitch}

        <TextField label="Titre" value={title} onChangeText={setTitle} placeholder="Ex. Dentiste, week-end à la mer" />

        <View style={{ flexDirection: "row", gap: space.md, alignItems: "flex-end" }}>
          <View style={{ flex: 1 }}>
            <DateField label="Date" value={date} onChange={changeDate} future />
          </View>
          <View style={{ flex: 1 }}>
            <TimeField label="Heure" value={time} onChange={setTime} />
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
              <View style={{ flexDirection: "row", gap: space.md, alignItems: "flex-end", marginTop: space.sm }}>
                <View style={{ flex: 1 }}>
                  <DateField label="Date de fin" value={endDate} onChange={setEndDate} future min={date ?? undefined} />
                </View>
                <View style={{ flex: 1 }}>
                  <TimeField label="Heure de fin" value={endTime} onChange={setEndTime} />
                </View>
              </View>
              {tooShort || tooLong ? (
                <Text size={12} tone="danger" accessibilityLiveRegion="polite">
                  {tooShort ? "La fin doit être après le début." : "62 jours au plus : choisis une fin plus proche."}
                </Text>
              ) : (
                <Text size={12} tone="faint">
                  {customMinutes !== null ? `Dure ${durationLabel(customMinutes)}. ` : ""}Sur plusieurs jours, il s'affiche chaque jour du planning.
                </Text>
              )}
            </>
          )}
        </View>

        <TextField label="Lieu (facultatif)" value={location} onChangeText={setLocation} placeholder="Ex. Cabinet du Dr Martin" maxLength={200} />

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

        <ReminderPicker value={reminders} onChange={setReminders} />
        <Text size={12} tone="faint">
          Il apparaît aussi dans le récap du matin du jour J, s'il est activé.
        </Text>

        <TextField label="Notes" value={notes} onChangeText={setNotes} multiline placeholder="Papiers à apporter, code de la porte…" />

        {!isValid && (
          <Text tone="muted" size={13} center>
            Pour {existing ? "enregistrer" : "ajouter le rendez-vous"}, il manque : {missing.join(", ")}.
          </Text>
        )}

        <Button label={existing ? "Enregistrer" : "Ajouter le rendez-vous"} variant="primary" block onPress={onSave} disabled={!isValid} loading={saving} />
      </KeyboardScrollView>
    </Screen>
  );
}
