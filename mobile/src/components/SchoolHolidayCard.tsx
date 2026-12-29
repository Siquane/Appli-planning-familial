import { useState } from "react";
import { router } from "expo-router";
import { View } from "react-native";
import { Card } from "./Card";
import { Chip } from "./Chip";
import { Text } from "./Text";
import { Pressable } from "./Touchable";
import { ChevronRightIcon, GiftIcon, PartyIcon, SchoolBagIcon, SunIcon } from "./icons";
import { useSchoolHolidays, useSetSchoolZone } from "../hooks/useApi";
import { bannerLines, holidayBanner, shortDays } from "../lib/schoolHolidays";
import { useToastStore } from "../state/toastStore";
import { errorText } from "../lib/errors";
import { color, space } from "../theme/tokens";
import type { SchoolZone } from "../api/types";

const ZONES: SchoolZone[] = ["A", "B", "C"];

/** L'anniversaire le plus proche (7 jours au plus), déjà mis en phrase. */
export interface BirthdayLine {
  text: string;
  today: boolean;
}

function ZonePicker({ zone, onPicked }: { zone: SchoolZone | "none" | null; onPicked?: () => void }) {
  const setZone = useSetSchoolZone();
  function choose(next: SchoolZone | "none") {
    onPicked?.();
    setZone.mutate(next, { onError: (e) => useToastStore.getState().show(errorText(e, "enregistrer la zone")) });
  }
  return (
    <View style={{ flexDirection: "row", gap: space.xs }}>
      {ZONES.map((z) => (
        <Chip key={z} label={`Zone ${z}`} selected={zone === z} onPress={() => choose(z)} fill />
      ))}
      <Chip label="Non merci" selected={zone === "none"} onPress={() => choose("none")} fill />
    </View>
  );
}

// Un seul bandeau fin au-dessus des tâches : vacances (ou dernier jour d'école)
// et anniversaire proche, chacun sur sa ligne. Le détail et les réglages s'ouvrent en la touchant,
// pour que la première tâche du jour reste haut dans l'écran.
export function DayBanner({ day, canEdit, birthday }: { day: string; canEdit: boolean; birthday: BirthdayLine | null }) {
  const { data } = useSchoolHolidays();
  const [open, setOpen] = useState(false);
  const [changing, setChanging] = useState(false);
  const banner = data?.zone ? holidayBanner(data.holidays, day) : null;
  if (!banner && !birthday) return null;

  const birthdays = () => router.push("/birthdays");
  // Rien à déplier : l'anniversaire seul ouvre sa page, les vacances seules d'un enfant sont juste une info.
  const expandable = !!banner && (canEdit || !!birthday);
  const lines = bannerLines(banner, birthday?.text ?? null);
  // Une icône par sujet ; le détail des vacances (« Rentrée… ») s'aligne dessous, sans icône.
  const icons = [banner ? (banner.during ? SunIcon : SchoolBagIcon) : null, birthday ? (birthday.today ? PartyIcon : GiftIcon) : null].filter((i) => i !== null);
  const shown = expandable && open;

  return (
    <Card style={{ gap: 0, paddingVertical: 0, borderWidth: 1, borderColor: color.amber + "60" }}>
      <Pressable
        onPress={expandable ? () => setOpen(!open) : birthday ? birthdays : undefined}
        disabled={!expandable && !birthday}
        accessibilityRole={expandable || birthday ? "button" : "text"}
        accessibilityState={expandable ? { expanded: open } : undefined}
        accessibilityLabel={lines.join(", ")}
        style={{ minHeight: 44, paddingVertical: space.xs, flexDirection: "row", alignItems: "center", gap: space.sm }}
      >
        <View style={{ flex: 1, gap: space.xs }}>
          {lines.map((line, i) => {
            const Icon = icons[i];
            return (
              <View key={line} style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}>
                <View style={{ width: 16 }}>{Icon ? <Icon size={16} color={color.amber} /> : null}</View>
                <Text size={13} weight="medium" style={{ flex: 1 }}>
                  {shortDays(line)}
                </Text>
              </View>
            );
          })}
        </View>
        {expandable || birthday ? (
          <View style={{ transform: [{ rotate: expandable ? (open ? "-90deg" : "90deg") : "0deg" }] }}>
            <ChevronRightIcon size={14} color={color.neutral500} />
          </View>
        ) : null}
      </Pressable>
      {shown && banner ? (
        <View style={{ paddingBottom: space.xs }}>
          {birthday ? (
            <>
              <Text size={13} tone="muted" style={{ paddingBottom: space.xs }}>
                {banner.detail}
              </Text>
              <BannerLink label="Voir les anniversaires" onPress={birthdays} />
            </>
          ) : null}
          {canEdit ? (
            <>
              <BannerLink label="Régler les tâches pendant les vacances" onPress={() => router.push("/holiday-tasks")} />
              <BannerLink label={`Zone ${data!.zone} · changer`} expanded={changing} onPress={() => setChanging(!changing)} />
              {changing ? (
                <View style={{ paddingVertical: space.xs }}>
                  <ZonePicker zone={data!.zone} onPicked={() => setChanging(false)} />
                </View>
              ) : null}
            </>
          ) : null}
        </View>
      ) : null}
    </Card>
  );
}

function BannerLink({ label, onPress, expanded }: { label: string; onPress: () => void; expanded?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole={expanded === undefined ? "link" : "button"}
      accessibilityState={expanded === undefined ? undefined : { expanded }}
      style={{ minHeight: 44, justifyContent: "center", borderTopWidth: 1, borderTopColor: color.divider }}
    >
      <Text size={13} weight="medium" tone="accent">
        {label}
      </Text>
    </Pressable>
  );
}

/** Tant que la zone n'est pas choisie, un adulte la choisit ici, sous les tâches du jour. */
export function SchoolZoneSetup({ canEdit }: { canEdit: boolean }) {
  const { data } = useSchoolHolidays();
  if (!data || data.zone !== null || !canEdit) return null;
  return (
    <Card style={{ gap: space.sm }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}>
        <SunIcon size={16} color={color.amber} />
        <Text heading weight="semibold" size={16} style={{ flex: 1 }}>
          Vacances scolaires
        </Text>
      </View>
      <Text size={13} tone="muted">
        Choisis ta zone pour voir les vacances dans le planning.
      </Text>
      <Text size={12} tone="faint">
        Zone A : Lyon, Bordeaux, Grenoble. Zone B : Lille, Nantes, Marseille, Rennes. Zone C : Paris, Toulouse, Montpellier.
      </Text>
      <ZonePicker zone={null} />
    </Card>
  );
}
