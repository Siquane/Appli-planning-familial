import { Linking, Platform, ScrollView, Switch, View } from "react-native";
import { router } from "expo-router";
import { Pressable } from "../src/components/Touchable";
import { Screen } from "../src/components/Screen";
import { TopBar } from "../src/components/TopBar";
import { Text } from "../src/components/Text";
import { Card } from "../src/components/Card";
import { Button } from "../src/components/Button";
import { useFamily, useFamilyAlerts, useMarkAllNotificationsRead, useMarkNotificationRead, useNotifications, useSetFamilyAlerts } from "../src/hooks/useApi";
import { registerPushToken } from "../src/lib/pushAlerts";
import { color, gutter, space } from "../src/theme/tokens";
import { useSettingsStore } from "../src/state/settingsStore";
import { confirmReminderPermission, DIGEST_HOUR } from "../src/lib/notifications";
import { EmptyState } from "../src/components/Playful";
import { TimeField } from "../src/components/TimeField";

export default function NotificationsScreen() {
  const { data: notifications = [] } = useNotifications();
  const markRead = useMarkNotificationRead();
  const markAllRead = useMarkAllNotificationsRead();

  const today = notifications.filter((n) => n.group === "today");
  const week = notifications.filter((n) => n.group === "week");
  const hasUnread = notifications.some((n) => n.unread);
  const eveningDigest = useSettingsStore((st) => st.eveningDigest);
  const setEveningDigest = useSettingsStore((st) => st.setEveningDigest);
  const morningDigest = useSettingsStore((st) => st.morningDigest);
  const setMorningDigest = useSettingsStore((st) => st.setMorningDigest);
  const morningTime = useSettingsStore((st) => st.morningTime);
  const setMorningTime = useSettingsStore((st) => st.setMorningTime);
  const taskReminders = useSettingsStore((st) => st.taskReminders);
  const setTaskReminders = useSettingsStore((st) => st.setTaskReminders);

  async function toggleTaskReminders(on: boolean) {
    await setTaskReminders(on);
    if (on) await confirmReminderPermission();
  }

  async function toggleMorning(on: boolean) {
    await setMorningDigest(on);
    if (on) await confirmReminderPermission();
  }

  // Alertes de la famille : seulement quand d'autres comptes partagent la famille.
  const { data: family } = useFamily();
  const sharedFamily = (family?.accounts.length ?? 0) > 1;
  const { data: familyAlerts = true } = useFamilyAlerts();
  const setFamilyAlerts = useSetFamilyAlerts();

  async function toggleFamilyAlerts(on: boolean) {
    setFamilyAlerts.mutate(on);
    if (on && (await confirmReminderPermission())) registerPushToken();
  }

  async function toggleDigest(on: boolean) {
    await setEveningDigest(on);
    if (on) await confirmReminderPermission();
  }

  return (
    <Screen scroll={false} padded={false}>
      <TopBar onBack={() => router.back()} title="Notifications" right={hasUnread ? <Button label="Tout marquer lu" variant="ghost" style={{ marginVertical: -5, marginRight: -space.sm * 1.2 }} onPress={() => markAllRead.mutate()} /> : undefined} />
      <ScrollView contentContainerStyle={{ padding: gutter, gap: gutter }} showsVerticalScrollIndicator={false}>

      <Pressable onPress={() => toggleTaskReminders(!taskReminders)} accessibilityRole="switch" accessibilityState={{ checked: taskReminders }}>
        <Card row style={{ alignItems: "center" }}>
          <View style={{ flex: 1 }}>
            <Text size={15} weight="medium">
              Rappels des tâches
            </Text>
            <Text size={12} tone="faint">
              {taskReminders
                ? "Une notification avant chaque tâche qui a un rappel."
                : "Coupés sur ce téléphone. Chaque tâche garde son réglage pour quand tu rallumes."}
            </Text>
          </View>
          <Switch
            value={taskReminders}
            onValueChange={toggleTaskReminders}
            trackColor={{ false: color.neutral700, true: color.accent700 }}
            thumbColor={taskReminders ? color.accent300 : color.neutral300}
          />
        </Card>
      </Pressable>
      {taskReminders && Platform.OS !== "web" && (
        <Card style={{ gap: space.sm }}>
          <Text size={12} tone="faint">
            Les rappels s'affichent en haut de l'écran, avec son et vibration. Pour qu'ils sonnent même en mode silencieux ou « Ne pas déranger », autorise Passerelle dans les réglages du téléphone.
          </Text>
          <Button label="Ouvrir les réglages du téléphone" variant="ghost" onPress={() => Linking.openSettings().catch(() => {})} />
        </Card>
      )}

      <Card style={{ gap: space.sm }}>
        <Pressable onPress={() => toggleMorning(!morningDigest)} accessibilityRole="switch" accessibilityState={{ checked: morningDigest }} style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}>
          <View style={{ flex: 1 }}>
            <Text size={15} weight="medium">
              Récap du matin
            </Text>
            <Text size={12} tone="faint">
              Chaque matin, toutes les tâches du jour, avec qui les fait.
            </Text>
          </View>
          <Switch
            value={morningDigest}
            onValueChange={toggleMorning}
            trackColor={{ false: color.neutral700, true: color.accent700 }}
            thumbColor={morningDigest ? color.accent300 : color.neutral300}
          />
        </Pressable>
        {morningDigest && (
          <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}>
            <Text size={13} tone="muted" style={{ flex: 1 }}>
              Heure
            </Text>
            <TimeField value={morningTime} onChange={setMorningTime} />
          </View>
        )}
      </Card>

      <Pressable onPress={() => toggleDigest(!eveningDigest)} accessibilityRole="switch" accessibilityState={{ checked: eveningDigest }}>
        <Card row style={{ alignItems: "center" }}>
          <View style={{ flex: 1 }}>
            <Text size={15} weight="medium">
              Récap du soir
            </Text>
            <Text size={12} tone="faint">
              Chaque soir à {DIGEST_HOUR} h, les tâches du lendemain.
            </Text>
          </View>
          <Switch
            value={eveningDigest}
            onValueChange={toggleDigest}
            trackColor={{ false: color.neutral700, true: color.accent700 }}
            thumbColor={eveningDigest ? color.accent300 : color.neutral300}
          />
        </Card>
      </Pressable>

      {sharedFamily && (
        <Pressable onPress={() => toggleFamilyAlerts(!familyAlerts)} accessibilityRole="switch" accessibilityState={{ checked: familyAlerts }}>
          <Card row style={{ alignItems: "center" }}>
            <View style={{ flex: 1 }}>
              <Text size={15} weight="medium">
                Modifications de la famille
              </Text>
              <Text size={12} tone="faint">
                Quand quelqu'un d'autre change le planning, les repas, les courses ou les recettes.
              </Text>
            </View>
            <Switch
              value={familyAlerts}
              onValueChange={toggleFamilyAlerts}
              trackColor={{ false: color.neutral700, true: color.accent700 }}
              thumbColor={familyAlerts ? color.accent300 : color.neutral300}
            />
          </Card>
        </Pressable>
      )}

      {notifications.length === 0 ? (
        <Card>
          <EmptyState title="Tout est calme 🌙" detail="Aucune notification pour le moment." />
        </Card>
      ) : (
        <>
          {today.length > 0 && <NotificationGroup title="Aujourd'hui" items={today} onRead={(id) => markRead.mutate(id)} />}
          {week.length > 0 && <NotificationGroup title="Cette semaine" items={week} onRead={(id) => markRead.mutate(id)} />}
        </>
      )}
      </ScrollView>
    </Screen>
  );
}

function NotificationGroup({
  title,
  items,
  onRead,
}: {
  title: string;
  items: { id: string; title: string; unread: boolean }[];
  onRead: (id: string) => void;
}) {
  return (
    <View style={{ gap: space.sm }}>
      <Text heading weight="semibold" size={16}>
        {title}
      </Text>
      {items.map((n) => (
        <Pressable key={n.id} onPress={() => n.unread && onRead(n.id)}>
          <Card row style={{ alignItems: "center" }}>
            {n.unread && <View style={{ width: 7, height: 7, borderRadius: 3.5, backgroundColor: color.accent }} />}
            <Text size={13} style={{ flex: 1, marginLeft: n.unread ? space.sm : 0 }} tone={n.unread ? "text" : "muted"}>
              {n.title}
            </Text>
          </Card>
        </Pressable>
      ))}
    </View>
  );
}
