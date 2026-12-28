import { View } from "react-native";
import { Pressable } from "./Touchable";
import { Card } from "./Card";
import { Text } from "./Text";
import { Tag } from "./Tag";
import { PinIcon } from "./icons";
import { color, space } from "../theme/tokens";
import type { PhoneDayEvent } from "../lib/phoneCalendar";
import { openPhoneEvent } from "../lib/phoneCalendarSync";
import { useToastStore } from "../state/toastStore";

// Un événement du calendrier du téléphone dans le Planning : même mise en page
// qu'une tâche, sans case à cocher. Le toucher l'ouvre dans le calendrier du téléphone.
export function PhoneEventCard({ event }: { event: PhoneDayEvent }) {
  const tint = event.color ?? color.neutral500;
  return (
    <Pressable
      onPress={() => openPhoneEvent(event).catch(() => useToastStore.getState().show("Impossible d'ouvrir ce rendez-vous. Cherche-le dans le calendrier du téléphone."))}
      accessibilityRole="button"
      accessibilityLabel={`${event.title}, ${event.time || "toute la journée"}, calendrier du téléphone`}
      accessibilityHint="Ouvre le calendrier du téléphone"
    >
      <Card row style={{ alignItems: "center", gap: space.md, paddingVertical: space.md, paddingHorizontal: space.md, borderWidth: 1, borderColor: color.divider, backgroundColor: "transparent" }}>
        <View style={{ width: 52, gap: 2 }}>
          <Text mono={!!event.time} size={event.time ? 13 : 12} weight="medium">
            {event.time || "Journée"}
          </Text>
          {event.until ? (
            <Text size={11} tone="faint" mono numberOfLines={1}>
              {event.until}
            </Text>
          ) : null}
        </View>
        <View style={{ flex: 1, gap: space.xs }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: space.xs }}>
            <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: tint }} />
            <Text weight="medium" size={15} numberOfLines={1} style={{ flexShrink: 1 }}>
              {event.title}
            </Text>
          </View>
          {event.location ? (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 3 }}>
              <PinIcon size={11} color={color.neutral500} />
              <Text size={11} tone="faint" numberOfLines={1} style={{ flexShrink: 1 }}>
                {event.location}
              </Text>
            </View>
          ) : null}
          <View style={{ flexDirection: "row" }}>
            <Tag label="Téléphone" tint={color.neutral400} />
          </View>
        </View>
      </Card>
    </Pressable>
  );
}
