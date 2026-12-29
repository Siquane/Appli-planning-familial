import { useState } from "react";
import { Pressable } from "../../src/components/Touchable";
import { View } from "react-native";
import { router } from "expo-router";
import { Screen } from "../../src/components/Screen";
import { Text } from "../../src/components/Text";
import { TextField } from "../../src/components/TextField";
import { Button } from "../../src/components/Button";
import { Card } from "../../src/components/Card";
import { StepDots } from "../../src/components/StepDots";
import { MemberAvatar } from "../../src/components/MemberAvatar";
import { TrashIcon } from "../../src/components/icons";

import { useCreateMember, useDeleteMember, useMembers } from "../../src/hooks/useApi";
import { color, space } from "../../src/theme/tokens";
import type { Tint } from "../../src/api/types";

const TINTS: Tint[] = ["accent", "accent2", "neutral"];

export default function MembersOnboardingScreen() {
  const { data: members = [] } = useMembers();
  const createMember = useCreateMember();
  const deleteMember = useDeleteMember();
  const [name, setName] = useState("");
  const [tintIndex, setTintIndex] = useState(0);

  function addMember() {
    if (!name.trim()) return;
    createMember.mutate({ name: name.trim(), tint: TINTS[tintIndex % TINTS.length] });
    setName("");
    setTintIndex((i) => i + 1);
  }

  return (
    <Screen keyboard style={{ justifyContent: "space-between", flexGrow: 1 }}>
      <View style={{ gap: space.lg }}>
        <View style={{ gap: space.xs }}>
          <Text heading weight="semibold" size={22}>
            Qui compose la famille ?
          </Text>
          <Text tone="muted" size={15}>
            Ajoute chaque membre : tu pourras ensuite leur attribuer des tâches.
          </Text>
        </View>

        <View style={{ flexDirection: "row", gap: space.sm }}>
          <View style={{ flex: 1 }}>
            <TextField value={name} onChangeText={setName} placeholder="Prénom" onSubmitEditing={addMember} returnKeyType="done" />
          </View>
          <Button label="Ajouter" variant="secondary" onPress={addMember} disabled={!name.trim()} />
        </View>

        <View style={{ gap: space.sm }}>
          {members.map((m) => {
            return (
              <Card key={m.id} row style={{ alignItems: "center" }}>
                <MemberAvatar member={m} size={32} />
                <Text weight="medium" size={15} style={{ flex: 1, marginLeft: space.sm }}>
                  {m.name}
                </Text>
                <Pressable hitSlop={14} onPress={() => deleteMember.mutate(m.id)} accessibilityLabel={`Supprimer ${m.name}`}>
                  <TrashIcon size={16} color={color.neutral500} />
                </Pressable>
              </Card>
            );
          })}
        </View>
      </View>

      <View style={{ gap: space.md, alignItems: "center" }}>
        <StepDots step={1} total={5} />
        <Button label="Continuer" variant="primary" block onPress={() => router.push("/(onboarding)/constraints")} disabled={members.length === 0} />
      </View>
    </Screen>
  );
}
