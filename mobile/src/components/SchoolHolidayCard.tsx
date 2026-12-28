import { useState } from "react";
import { router } from "expo-router";
import { View } from "react-native";
import { Card } from "./Card";
import { Chip } from "./Chip";
import { Text } from "./Text";
import { Pressable } from "./Touchable";
import { SchoolBagIcon, SunIcon } from "./icons";
import { useSchoolHolidays, useSetSchoolZone } from "../hooks/useApi";
import { holidayBanner } from "../lib/schoolHolidays";
import { useToastStore } from "../state/toastStore";
import { errorText } from "../lib/errors";
import { color, space } from "../theme/tokens";
import type { SchoolZone } from "../api/types";

const ZONES: SchoolZone[] = ["A", "B", "C"];

// Vacances scolaires dans le planning : un bandeau pendant les vacances et le
// dernier jour d'école. Tant que la zone n'est pas choisie, un adulte la choisit ici.
// `part` : « banner » (le bandeau, en haut du jour) ou « setup » (le choix de la
// zone, sous les tâches du jour pour ne pas les cacher).
export function SchoolHolidayCard({ day, canEdit, part }: { day: string; canEdit: boolean; part: "banner" | "setup" }) {
  const { data } = useSchoolHolidays();
  const setZone = useSetSchoolZone();
  const [changing, setChanging] = useState(false);
  if (!data) return null;

  function choose(zone: SchoolZone | "none") {
    setChanging(false);
    setZone.mutate(zone, { onError: (e) => useToastStore.getState().show(errorText(e, "enregistrer la zone")) });
  }

  const picker = (
    <View style={{ flexDirection: "row", gap: space.xs }}>
      {ZONES.map((z) => (
        <Chip key={z} label={`Zone ${z}`} selected={data.zone === z} onPress={() => choose(z)} fill />
      ))}
      <Chip label="Non merci" selected={data.zone === "none"} onPress={() => choose("none")} fill />
    </View>
  );

  if (data.zone === null) {
    if (!canEdit || part !== "setup") return null;
    return (
      <Card style={{ gap: space.sm }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}>
          <SunIcon size={16} color={color.amber} />
          <Text size={15} weight="medium" style={{ flex: 1 }}>
            Vacances scolaires
          </Text>
        </View>
        <Text size={13} tone="muted">
          Choisis ta zone pour voir les vacances dans le planning.
        </Text>
        <Text size={12} tone="faint">
          Zone A : Lyon, Bordeaux, Grenoble. Zone B : Lille, Nantes, Marseille, Rennes. Zone C : Paris, Toulouse, Montpellier.
        </Text>
        {picker}
      </Card>
    );
  }

  if (part !== "banner") return null;
  const banner = holidayBanner(data.holidays, day);
  if (!banner) return null;
  const Icon = banner.during ? SunIcon : SchoolBagIcon;
  return (
    <Card style={{ gap: space.sm, borderWidth: 1, borderColor: color.amber + "60" }}>
      <Pressable
        onPress={canEdit ? () => setChanging(!changing) : undefined}
        disabled={!canEdit}
        accessibilityRole={canEdit ? "button" : undefined}
        accessibilityLabel={`${banner.title}, ${banner.detail}${canEdit ? ". Touche pour changer de zone." : ""}`}
        style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}
      >
        <Icon size={18} color={color.amber} />
        <View style={{ flex: 1 }}>
          <Text size={15} weight="semibold">
            {banner.title}
          </Text>
          <Text size={12} tone="muted">
            {banner.detail}
          </Text>
        </View>
        {canEdit ? (
          <Text size={12} tone="faint">
            Zone {data.zone}
          </Text>
        ) : null}
      </Pressable>
      {canEdit ? (
        <Pressable onPress={() => router.push("/holiday-tasks")} accessibilityRole="link" hitSlop={8}>
          <Text size={13} weight="medium" tone="accent">
            Régler les tâches pendant les vacances
          </Text>
        </Pressable>
      ) : null}
      {changing ? picker : null}
    </Card>
  );
}
