import { useState } from "react";
import { View } from "react-native";
import { Card } from "./Card";
import { Chip } from "./Chip";
import { Text } from "./Text";
import { TextField } from "./TextField";
import { Button } from "./Button";
import { BellIcon } from "./icons";
import { color, space } from "../theme/tokens";
import { useSettingsStore } from "../state/settingsStore";
import { confirmReminderPermission } from "../lib/notifications";
import { ALL_DAY_PRESETS, customReminder, MAX_REMINDERS, REMINDER_PRESETS, reminderLabel, type ReminderCode, type ReminderUnit } from "../lib/taskReminders";

interface Props {
  value: ReminderCode[];
  onChange: (next: ReminderCode[]) => void;
  /** Journée entière : le matin, la veille ou des jours avant. */
  allDay?: boolean;
}

const UNITS: { key: ReminderUnit; label: string }[] = [
  { key: "min", label: "min" },
  { key: "h", label: "heures" },
  { key: "j", label: "jours" },
];

// Rappels d'une tâche : des choix tout prêts à cocher (plusieurs à la fois)
// et « Autre » pour taper un délai. Enregistrés avec la tâche, donc pour
// toute la famille ; l'interrupteur de l'écran Notifications coupe tout sur
// ce téléphone.
export function ReminderPicker({ value, onChange, allDay = false }: Props) {
  const allOff = !useSettingsStore((s) => s.taskReminders);
  const [otherOpen, setOtherOpen] = useState(false);
  const [amount, setAmount] = useState("");
  const [chosenUnit, setUnit] = useState<ReminderUnit>("min");
  const unit = allDay ? "j" : chosenUnit;
  const presets = allDay ? ALL_DAY_PRESETS : REMINDER_PRESETS;
  const full = value.length >= MAX_REMINDERS;
  const extra = value.filter((c) => !presets.includes(c));

  function toggle(code: ReminderCode) {
    if (value.includes(code)) return onChange(value.filter((c) => c !== code));
    if (full) return;
    if (value.length === 0) confirmReminderPermission();
    onChange([...value, code]);
  }

  const typed = customReminder(Number(amount.trim()), unit);
  function addOther() {
    if (!typed) return;
    if (!value.includes(typed)) toggle(typed);
    setAmount("");
    setOtherOpen(false);
  }

  const hint = allOff
    ? "Les rappels sont coupés sur ce téléphone (écran Notifications)."
    : value.length === 0
      ? "Choisis un ou plusieurs moments pour recevoir une notification."
      : full
        ? `${MAX_REMINDERS} rappels au plus. Retire-en un pour en choisir un autre.`
        : `${value.length} rappel${value.length > 1 ? "s" : ""} pour toute la famille.`;

  return (
    <Card style={{ gap: space.sm, borderWidth: 1, borderColor: value.length > 0 ? color.accent600 : color.divider }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}>
        <View
          style={{
            width: 34,
            height: 34,
            borderRadius: 17,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: value.length > 0 ? color.accent800 : color.neutral900,
          }}
        >
          <BellIcon size={18} color={value.length > 0 ? color.accent200 : color.neutral400} />
        </View>
        <View style={{ flex: 1 }}>
          <Text size={15} weight="medium">
            Rappels
          </Text>
          <Text size={12} tone={value.length > 0 && !allOff ? "accent" : "faint"}>
            {hint}
          </Text>
        </View>
      </View>

      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.xs }} accessibilityLabel="Moments des rappels">
        {presets.map((code) => (
          <Chip key={code} label={reminderLabel(code)} selected={value.includes(code)} onPress={() => toggle(code)} size="sm" />
        ))}
        {extra.map((code) => (
          <Chip key={code} label={`${reminderLabel(code)} ✕`} selected onPress={() => toggle(code)} size="sm" />
        ))}
        {!full && <Chip label="Autre…" selected={otherOpen} onPress={() => setOtherOpen((v) => !v)} size="sm" />}
      </View>

      {otherOpen && !full && (
        <View style={{ gap: space.sm }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}>
            <View style={{ width: 80 }}>
              <TextField value={amount} onChangeText={(t) => setAmount(t.replace(/[^0-9]/g, ""))} keyboardType="number-pad" placeholder={allDay ? "3" : "45"} accessibilityLabel="Combien de temps avant" maxLength={3} />
            </View>
            {UNITS.filter((u) => !allDay || u.key === "j").map((u) => (
              <Chip key={u.key} label={u.label} selected={unit === u.key} onPress={() => setUnit(u.key)} size="sm" />
            ))}
          </View>
          <Text size={12} tone="faint">
            {typed ? `Une notification ${reminderLabel(typed).toLowerCase()}.` : amount ? allDay ? "Choisis entre 1 et 30 jours." : "Choisis un délai entre 1 minute et 30 jours." : allDay ? "Combien de jours avant ?" : "Combien de temps avant la tâche ?"}
          </Text>
          <Button label="Ajouter ce rappel" onPress={addOther} disabled={!typed} />
        </View>
      )}
    </Card>
  );
}
