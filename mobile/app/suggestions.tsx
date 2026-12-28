import { useState } from "react";
import { View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { KeyboardScrollView } from "../src/components/KeyboardScrollView";
import { Screen } from "../src/components/Screen";
import { Text } from "../src/components/Text";
import { Card } from "../src/components/Card";
import { Button } from "../src/components/Button";
import { TopBar } from "../src/components/TopBar";
import { TextField } from "../src/components/TextField";
import { Avatar } from "../src/components/Avatar";
import { useMembers, useTasks, useUpdateMember } from "../src/hooks/useApi";
import { memberAge } from "../src/lib/stars";
import { AGE_BRACKETS, bracketForAge, transversalTasksForAge } from "../src/lib/ageTasks";
import { color, space, gutter } from "../src/theme/tokens";
import type { Member } from "../src/api/types";
import { de } from "../src/lib/elision";

function AgeSetter({ member }: { member: Member }) {
  const [value, setValue] = useState("");
  const updateMember = useUpdateMember();
  const age = Number(value);
  const valid = value.trim().length > 0 && Number.isInteger(age) && age >= 0 && age <= 120;

  return (
    <Card row style={{ alignItems: "center" }}>
      <Avatar
        initials={member.initials}
        bg={member.tint === "neutral" ? color.neutral700 : color.accent800}
        fg={member.tint === "neutral" ? color.neutral100 : color.accent100}
        size={28}
      />
      <Text size={15} style={{ flex: 1, marginLeft: space.sm }}>
        {member.name}
      </Text>
      <View style={{ width: 64 }}>
        <TextField value={value} onChangeText={setValue} placeholder="Âge" accessibilityLabel={`Âge ${de(member.name)}`} keyboardType="number-pad" />
      </View>
      <Button
        label="Valider"
        variant="ghost"
        disabled={!valid}
        loading={updateMember.isPending}
        onPress={() => updateMember.mutate({ id: member.id, data: { age } })}
      />
    </Card>
  );
}

export default function SuggestionsScreen() {
  const { onboarding } = useLocalSearchParams<{ onboarding?: string }>();
  const fromOnboarding = onboarding === "1";
  const { data: members = [] } = useMembers();
  const { data: tasks = [] } = useTasks();
  const goHome = () => router.replace("/(tabs)/home");

  const withAge = members.flatMap((m) => {
    const age = memberAge(m);
    return age === null ? [] : [{ ...m, age }];
  });
  const withoutAge = members.filter((m) => memberAge(m) === null);

  function goCreate(memberId: string, title: string, category: string, duration: number) {
    router.push({
      pathname: "/task/new",
      params: { title, category, recurring: "1", duration: String(duration), member: memberId },
    });
  }

  return (
    <Screen scroll={false} padded={false}>
      <TopBar title="Suggestions selon l'âge" onBack={fromOnboarding ? goHome : () => router.back()} />
      <KeyboardScrollView contentContainerStyle={{ padding: gutter, gap: space.md }} showsVerticalScrollIndicator={false}>
        <Text tone="muted" size={13}>
          Des tâches récurrentes courantes pour l'âge de chaque membre. Touche une suggestion pour la créer : tu choisiras ensuite le jour et l'heure.
        </Text>

        {withAge.length === 0 && withoutAge.length === 0 && (
          <Card style={{ alignItems: "center", paddingVertical: space.xl }}>
            <Text tone="muted" size={13} center>
              Ajoute un membre dans l'onglet Famille pour voir des suggestions.
            </Text>
          </Card>
        )}

        {withoutAge.length > 0 && (
          <View style={{ gap: space.sm }}>
            <Text weight="medium" size={13} tone="muted">
              Renseigne l'âge pour voir des suggestions
            </Text>
            {withoutAge.map((m) => (
              <AgeSetter key={m.id} member={m} />
            ))}
          </View>
        )}

        {withAge.map((member) => {
          const bracket = bracketForAge(member.age);
          const existingTitles = new Set(
            tasks.filter((t) => t.memberIds.includes(member.id)).map((t) => t.title.toLowerCase())
          );
          // Suggestions de la tranche d'âge (si le membre en a une) + celles
          // valables à tout âge (repas, hygiène, sommeil...) — c'est ce qui
          // couvre aussi les adultes 18-64 ans, sans tranche dédiée.
          const combined = [...(bracket?.tasks ?? []), ...transversalTasksForAge(member.age)];
          const suggestions = combined.filter((t) => !existingTitles.has(t.title.toLowerCase()));

          return (
            <View key={member.id} style={{ gap: space.sm }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}>
                <Avatar
                  initials={member.initials}
                  bg={member.tint === "neutral" ? color.neutral700 : color.accent800}
                  fg={member.tint === "neutral" ? color.neutral100 : color.accent100}
                  size={28}
                />
                <Text weight="medium" size={15}>
                  {member.name}
                </Text>
                <Text tone="faint" size={13} mono>
                  {bracket ? bracket.label : `${member.age} ans`}
                </Text>
              </View>

              {suggestions.length === 0 && (
                <Card>
                  <Text tone="muted" size={13}>
                    Toutes les tâches suggérées pour {member.name} sont déjà dans le planning.
                  </Text>
                </Card>
              )}

              {suggestions.map((s) => (
                <Card key={s.title} row style={{ alignItems: "center" }}>
                  <View style={{ flex: 1 }}>
                    <Text size={15}>{s.title}</Text>
                    <Text size={12} tone="faint">
                      {s.category} · {s.duration} min
                    </Text>
                  </View>
                  <Button label="Ajouter" variant="ghost" onPress={() => goCreate(member.id, s.title, s.category, s.duration)} />
                </Card>
              ))}
            </View>
          );
        })}

        <Text tone="faint" size={12} style={{ marginTop: space.sm }}>
          Repères tirés de guides parentaux courants (Naître et grandir, GoHenry…) — à ajuster selon ta famille. Tranches disponibles :{" "}
          {AGE_BRACKETS.map((b) => b.label).join(", ")}.
        </Text>

        {fromOnboarding && (
          <Button label="Continuer vers l'accueil" variant="primary" block onPress={goHome} style={{ marginTop: space.sm }} />
        )}
      </KeyboardScrollView>
    </Screen>
  );
}
