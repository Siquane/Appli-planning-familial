import { useState } from "react";
import { ScrollView, View } from "react-native";
import { Pressable } from "../../src/components/Touchable";
import { router, type Href } from "expo-router";
import { Screen } from "../../src/components/Screen";
import { Text } from "../../src/components/Text";
import { Card } from "../../src/components/Card";
import { Avatar } from "../../src/components/Avatar";
import { TextField } from "../../src/components/TextField";
import { Button } from "../../src/components/Button";
import { TabHeader } from "../../src/components/PageHeader";
import { BookIcon, ChevronRightIcon, DocumentIcon, GiftIcon, LinkIcon, NoteIcon, PhoneIcon, PlusIcon, StarIcon } from "../../src/components/icons";
import { useChildAccesses, useCreateMember, useFamily, useMembers, useStars } from "../../src/hooks/useApi";
import { memberColor } from "../../src/lib/planningView";
import { memberAge, weekKey } from "../../src/lib/stars";
import { daysUntilBirthday, nextBirthdayOccurrence } from "../../src/lib/notifications";
import { useIsChildAccount } from "../../src/state/authStore";
import type { Tint } from "../../src/api/types";
import { color, space, gutter } from "../../src/theme/tokens";
import { de } from "../../src/lib/elision";

// Same rotation as onboarding, so new members keep alternating colors.
const TINTS: Tint[] = ["accent", "accent2", "neutral"];

type Link = { label: string; detail: string; href: Href; Icon: (p: { size: number; color: string }) => React.JSX.Element; tint: () => string };

// Deux groupes, pour voir d'un coup d'œil ce qui concerne les enfants et ce qui concerne la maison.
const GROUPS: { title: string; links: Link[] }[] = [
  {
    title: "Pour les enfants",
    links: [
      { label: "Étoiles", detail: "Tâches et récompenses", href: "/stars", Icon: StarIcon, tint: () => color.amber },
      { label: "Routines", detail: "Matin et soir", href: "/routines", Icon: BookIcon, tint: () => color.pillar3 },
      { label: "Accès à l'appli", detail: "Leurs comptes", href: "/family-access", Icon: PhoneIcon, tint: () => color.pillar1 },
    ],
  },
  {
    title: "Pour la maison",
    links: [
      { label: "Notes", detail: "Codes, listes, idées", href: "/notes", Icon: NoteIcon, tint: () => color.pillar4 },
      { label: "Documents", detail: "Carnets, assurances", href: "/documents", Icon: DocumentIcon, tint: () => color.pillar2 },
      { label: "Anniversaires", detail: "Et idées cadeaux", href: "/birthdays", Icon: GiftIcon, tint: () => color.pillar4 },
      { label: "Partager", detail: "Le planning, en lien", href: "/share", Icon: LinkIcon, tint: () => color.pillar1 },
    ],
  },
];

// Ce qu'un compte enfant ne gère pas.
const ADULT_ONLY = ["Accès à l'appli", "Partager", "Routines"];

const LONG_DATE = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long" });

// « Famille » tab: who's in the family, and what belongs to everyone.
export default function FamilleTab() {
  const { data: members = [] } = useMembers();
  const createMember = useCreateMember();
  const isChild = useIsChildAccount();
  const [name, setName] = useState("");
  // Le champ « Prénom » ne s'ouvre qu'à la demande : ajouter un membre est rare.
  const [adding, setAdding] = useState(false);
  const { data: accesses = [] } = useChildAccesses();
  const { data: stars } = useStars(weekKey());
  const connected = new Set(accesses.filter((a) => a.accountId).map((a) => a.memberId));
  const balance = (id: string) => stars?.children.find((c) => c.memberId === id)?.balance;
  // Prochain anniversaire de la famille, pour la carte du haut.
  const next = members
    .filter((m) => m.birthday)
    .map((m) => ({ m, days: daysUntilBirthday(m.birthday!), date: nextBirthdayOccurrence(m.birthday!) }))
    .sort((a, b) => a.days - b.days)[0];
  const nextAge = next ? next.date.getFullYear() - Number(next.m.birthday!.slice(0, 4)) : null;
  const childCount = members.filter((m) => connected.has(m.id)).length;
  // Les adultes qui ont un compte (toi, l'autre parent) sont aussi de la famille : ils passent en tête,
  // sauf s'ils sont déjà dans les membres sous le même prénom.
  const { data: family } = useFamily();
  const memberNames = new Set(members.map((m) => m.name.trim().toLowerCase()));
  const adults = (family?.accounts ?? []).filter((a) => a.role !== "child" && !memberNames.has(a.name.trim().split(" ")[0].toLowerCase()) && !memberNames.has(a.name.trim().toLowerCase()));

  function addMember() {
    if (!name.trim()) return;
    createMember.mutate({ name: name.trim(), tint: TINTS[members.length % TINTS.length] });
    setName("");
    setAdding(false);
  }

  return (
    <Screen scroll={false} padded={false} edges={["top"]}>
      <ScrollView contentContainerStyle={{ padding: gutter, gap: space.md }} showsVerticalScrollIndicator={false}>
        <TabHeader title="Famille" />

        {next && (
          <Pressable onPress={() => router.push("/birthdays")} accessibilityRole="button">
            <Card style={{ flexDirection: "row", alignItems: "center", gap: space.md, padding: space.md, borderWidth: 1, borderColor: color.pillar4 + "40" }}>
              <View style={{ width: 52, height: 52, borderRadius: 16, backgroundColor: color.pillar4 + "29", alignItems: "center", justifyContent: "center" }}>
                <GiftIcon size={26} color={color.pillar4} />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text size={12} weight="semibold" style={{ color: color.pillar4 }}>
                  {next.days === 0 ? "Aujourd'hui" : next.days === 1 ? "Demain" : `Dans ${next.days} jours`}
                </Text>
                <Text heading weight="semibold" size={16} numberOfLines={2}>
                  Anniversaire {de(next.m.name)}
                  {nextAge && nextAge > 0 ? ` · ${nextAge} ans` : ""}
                </Text>
                <Text size={12} tone="faint">
                  {LONG_DATE.format(next.date).replace(/^./, (c) => c.toUpperCase())}
                </Text>
              </View>
              <ChevronRightIcon size={14} color={color.neutral500} />
            </Card>
          </Pressable>
        )}

        <View style={{ gap: space.sm }}>
          <View style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "space-between" }}>
            <Text heading weight="semibold" size={16}>
              Membres
            </Text>
            <Text size={12} tone="faint">
              {members.length + adults.length}
              {childCount > 0 ? ` · ${childCount} enfant${childCount > 1 ? "s" : ""} connecté${childCount > 1 ? "s" : ""}` : ""}
            </Text>
          </View>
          {!isChild && (
            <Text size={13} tone="faint">
              Touche un prénom pour ses goûts, ses allergies ou son accès à l'appli.
            </Text>
          )}
          <Card>
            {adults.map((a, i) => (
              <Pressable
                key={a.id}
                onPress={isChild ? undefined : () => router.push(a.isMe ? "/profile" : "/family-access")}
                disabled={isChild}
                accessibilityLabel={a.isMe ? "Ton profil" : `${a.name}, parent`}
                style={{ flexDirection: "row", alignItems: "center", gap: space.sm, paddingVertical: space.sm, borderTopWidth: i > 0 ? 1 : 0, borderTopColor: color.divider }}
              >
                <Avatar initials={a.name} bg={color.accent800} fg={color.accent100} size={34} />
                <View style={{ flex: 1, gap: 1 }}>
                  <Text size={15} weight="medium">
                    {a.name}
                    {a.isMe ? <Text size={15} tone="faint">{" (toi)"}</Text> : null}
                  </Text>
                  <Text size={12} tone="faint">
                    parent · {a.isMe ? "ton compte" : "a son compte"}
                  </Text>
                </View>
                {!isChild && <ChevronRightIcon size={14} color={color.neutral500} />}
              </Pressable>
            ))}
            {members.length === 0 && (
              <Text size={13} tone="muted">
                Aucun membre pour l'instant. Ajoute les personnes de ta famille pour leur attribuer des tâches.
              </Text>
            )}
            {members.map((m, i) => (
              <Pressable
                key={m.id}
                onPress={isChild ? undefined : () => router.push(`/member/${m.id}`)}
                disabled={isChild}
                accessibilityLabel={`Fiche ${de(m.name)}`}
                style={{ flexDirection: "row", alignItems: "center", gap: space.sm, paddingVertical: space.sm, borderTopWidth: i > 0 || adults.length > 0 ? 1 : 0, borderTopColor: color.divider }}
              >
                <Avatar initials={m.name.trim().charAt(0).toUpperCase()} bg={memberColor(i) + "29"} fg={memberColor(i)} size={34} />
                <View style={{ flex: 1, gap: 1 }}>
                  <Text size={15} weight="medium">
                    {m.name}
                  </Text>
                  <Text size={12} tone="faint">
                    {[memberAge(m) != null ? `${memberAge(m)} ans` : null, memberAge(m) != null ? (memberAge(m)! < 18 ? "enfant" : "parent") : null].filter(Boolean).join(" · ")}
                    {connected.has(m.id) ? <Text size={12} style={{ color: color.success }}>{memberAge(m) != null ? " · " : ""}connecté à l'appli</Text> : null}
                  </Text>
                </View>
                {balance(m.id) != null && (
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 2 }} accessibilityLabel={`${balance(m.id)} étoiles`}>
                    <StarIcon size={12} color={color.amber} />
                    <Text size={12} weight="semibold" style={{ color: color.amber }}>
                      {balance(m.id)}
                    </Text>
                  </View>
                )}
                {!isChild && <ChevronRightIcon size={14} color={color.neutral500} />}
              </Pressable>
            ))}
            {!isChild && !adding && (
              <Pressable
                onPress={() => setAdding(true)}
                accessibilityRole="button"
                style={{ flexDirection: "row", alignItems: "center", gap: space.sm, paddingVertical: space.sm, borderTopWidth: members.length > 0 ? 1 : 0, borderTopColor: color.divider }}
              >
                <View style={{ width: 34, height: 34, borderRadius: 17, borderWidth: 1.5, borderStyle: "dashed", borderColor: color.neutral500, alignItems: "center", justifyContent: "center" }}>
                  <PlusIcon size={14} color={color.accent} />
                </View>
                <Text size={15} weight="medium" tone="accent">
                  Ajouter un membre
                </Text>
              </Pressable>
            )}
          </Card>
          {!isChild && adding && (
            <View style={{ flexDirection: "row", gap: space.sm }}>
              <View style={{ flex: 1 }}>
                <TextField value={name} onChangeText={setName} placeholder="Prénom" accessibilityLabel="Prénom du nouveau membre" onSubmitEditing={addMember} returnKeyType="done" autoFocus />
              </View>
              <Button label="Ajouter" variant="secondary" onPress={addMember} disabled={!name.trim() || createMember.isPending} />
            </View>
          )}
        </View>

        {GROUPS.map((g) => {
          const links = g.links.filter((l) => !isChild || !ADULT_ONLY.includes(l.label));
          if (links.length === 0) return null;
          return (
            <View key={g.title} style={{ gap: space.sm }}>
              <Text heading weight="semibold" size={16}>
                {g.title}
              </Text>
              <Card style={{ padding: 0 }}>
                {links.map(({ label, detail, href, Icon, tint }, i) => (
                  <Pressable
                    key={label}
                    onPress={() => router.push(href)}
                    accessibilityRole="button"
                    accessibilityLabel={`${label}, ${detail}`}
                    style={{ flexDirection: "row", alignItems: "center", gap: space.md, paddingVertical: space.md, paddingHorizontal: space.md, borderTopWidth: i > 0 ? 1 : 0, borderTopColor: color.divider }}
                  >
                    <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: tint() + "29", alignItems: "center", justifyContent: "center" }}>
                      <Icon size={18} color={tint()} />
                    </View>
                    <View style={{ flex: 1, gap: 1 }}>
                      <Text size={15} weight="medium">
                        {label}
                      </Text>
                      <Text size={12} tone="faint" numberOfLines={1}>
                        {detail}
                      </Text>
                    </View>
                    <ChevronRightIcon size={14} color={color.neutral500} />
                  </Pressable>
                ))}
              </Card>
            </View>
          );
        })}
      </ScrollView>
    </Screen>
  );
}
