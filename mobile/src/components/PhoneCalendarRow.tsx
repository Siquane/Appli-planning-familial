import { useEffect, useState } from "react";
import { Platform, View } from "react-native";
import { Text } from "./Text";
import { Button } from "./Button";
import { Segmented } from "./Segmented";
import { CalendarIcon } from "./icons";
import { color, space } from "../theme/tokens";
import { connectPhoneCalendar, disconnectPhoneCalendar } from "../lib/phoneCalendarSync";
import { usePhoneCalendarStore } from "../state/phoneCalendarStore";
import { useToastStore } from "../state/toastStore";
import { COPY_WEEKS } from "../lib/phoneCalendar";

/** Mon profil, « Synchronisation calendrier » : la ligne du calendrier de ce téléphone. */
export function PhoneCalendarRow() {
  const { on, copy, save, hydrate } = usePhoneCalendarStore();
  useEffect(() => {
    hydrate();
  }, [hydrate]);
  const [busy, setBusy] = useState(false);
  const show = (message: string) => useToastStore.getState().show(message);

  async function toggle() {
    if (Platform.OS === "web") return show("Le calendrier du téléphone n'est disponible que dans l'appli mobile.");
    setBusy(true);
    try {
      if (on) {
        await disconnectPhoneCalendar();
        show("Calendrier du téléphone déconnecté. La copie de ton planning est retirée.");
      } else {
        const res = await connectPhoneCalendar();
        show(res.ok ? "Calendrier du téléphone connecté." : res.reason);
      }
    } catch {
      // Les erreurs du téléphone sont techniques et en anglais.
      show(on ? "La copie de ton planning n'a pas pu être retirée. Supprime le calendrier « Passerelle » dans l'appli calendrier du téléphone." : "Impossible de connecter le calendrier. Réessaie dans un instant.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={{ gap: space.sm, paddingVertical: space.sm, borderTopWidth: 1, borderTopColor: color.divider }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}>
        <CalendarIcon size={16} color={color.neutral400} />
        <View style={{ flex: 1 }}>
          <Text size={13}>{Platform.OS === "ios" ? "Apple Calendar" : "Calendrier du téléphone"}</Text>
          {on && (
            <Text size={12} tone="faint">
              Connecté sur ce téléphone
            </Text>
          )}
        </View>
        <Button label={on ? "Déconnecter" : "Connecter"} variant={on ? "secondary" : "ghost"} style={on ? undefined : { marginRight: -space.sm * 1.2 }} loading={busy} onPress={toggle} />
      </View>
      {on && (
        <>
          <Text size={12} tone="muted">
            Copier dans le téléphone
          </Text>
          <Segmented
            items={[
              { key: "all", label: "Tout le planning" },
              { key: "appointments", label: "Rendez-vous" },
            ]}
            value={copy}
            onChange={(v) => save({ copy: v })}
            tint={color.accent}
          />
          <Text size={12} tone="faint">
            {copy === "all"
              ? `Tes tâches des ${COPY_WEEKS} prochaines semaines et tes rendez-vous et événements vont dans un calendrier « Passerelle », mis à jour quand tu ouvres l'appli.`
              : "Tes rendez-vous et événements vont dans un calendrier « Passerelle », mis à jour quand tu ouvres l'appli."}{" "}
            Les rendez-vous du téléphone s'affichent dans ton Planning : ils restent sur ce téléphone, ta famille ne les voit pas.
          </Text>
        </>
      )}
    </View>
  );
}
