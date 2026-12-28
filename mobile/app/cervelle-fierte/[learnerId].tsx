import { useEffect, type ReactNode } from "react";
import { ActivityIndicator, Share, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { api, ApiError, API_URL } from "../../src/api/client";
import { Screen } from "../../src/components/Screen";
import { Text } from "../../src/components/Text";
import { Card } from "../../src/components/Card";
import { Button } from "../../src/components/Button";
import { KeyboardScrollView } from "../../src/components/KeyboardScrollView";
import { PrideReplyRow } from "../../src/components/PrideReplyRow";
import { TopBar } from "../../src/components/TopBar";
import { CheckIcon, StarIcon } from "../../src/components/icons";
import { weekdayOfDay } from "../../src/lib/appointments";
import { de } from "../../src/lib/elision";
import { errorText } from "../../src/lib/errors";
import { weekDots, type PrideReplies } from "../../src/lib/prideReply";
import { WEEKDAYS_FULL } from "../../src/lib/weekdays";
import { color, gutter, space } from "../../src/theme/tokens";

// « Journal de fierté » qu'un enfant envoie depuis Cervelle le dimanche : ce
// qu'il a appris, ce dont il est fier, ses jours de travail. Pas de note.
// Le parent peut répondre aux phrases qu'il veut (émoji, petit mot).

type Pride = {
  name: string;
  week: string;
  to: string;
  learned: { day: string; text: string }[];
  proud: { day: string; text: string }[];
  notions: string[];
  activeDays: number;
  minutes: number;
  badges: string[];
  message: string;
  sent: boolean;
  sharePath: string | null;
  /** Les jours travaillés (absent si le serveur n'est pas à jour). */
  days?: string[];
} & PrideReplies;

const MONTHS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
const dayLabel = (d: string) => `${Number(d.slice(8, 10))} ${MONTHS[Number(d.slice(5, 7)) - 1]}`;

/** Une phrase de l'enfant, avec son jour. */
function Entry({ day, text, first, children }: { day: string; text: string; first: boolean; children?: ReactNode }) {
  return (
    <View style={[{ gap: space.sm }, !first && { borderTopWidth: 1, borderTopColor: color.divider, paddingTop: space.md }]}>
      <View style={{ gap: 2 }}>
        <Text size={13} tone="muted">
          {WEEKDAYS_FULL[weekdayOfDay(day)]}
        </Text>
        <Text size={16}>{text}</Text>
      </View>
      {children}
    </View>
  );
}

/** Une pastille par jour, pleine les jours de travail : la régularité avant les minutes. */
function WeekDots({ week, days }: { week: string; days: string[] }) {
  const dots = weekDots(week, days);
  return (
    <View accessible accessibilityLabel={`Jours de travail : ${dots.filter((d) => d.on).map((d) => d.name).join(", ")}`} style={{ flexDirection: "row", justifyContent: "space-between" }}>
      {dots.map((d) => (
        <View key={d.name} style={{ alignItems: "center", gap: 4 }}>
          <View style={{ width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center", borderWidth: 1.5, borderColor: d.on ? color.accent500 : color.divider, backgroundColor: d.on ? color.accent500 : "transparent" }}>
            {d.on ? <CheckIcon size={16} color={color.bg} /> : null}
          </View>
          <Text size={12} tone="muted">
            {d.name[0]}
          </Text>
        </View>
      ))}
    </View>
  );
}

export default function CervellePrideScreen() {
  const { learnerId, week } = useLocalSearchParams<{ learnerId: string; week?: string }>();
  const queryKey = ["cervellePride", learnerId, week ?? ""];
  const { data, error, isFetching, refetch } = useQuery({
    queryKey,
    queryFn: () => api.get<{ pride: Pride }>(`/cervelle/learners/${learnerId}/pride${week ? `?week=${week}` : ""}`).then((r) => r.pride),
    enabled: !!learnerId,
  });

  useEffect(() => {
    if (data) api.post(`/cervelle/learners/${learnerId}/pride/seen${week ? `?week=${week}` : ""}`, {}).catch(() => undefined);
  }, [data?.week]);

  const p = data;
  if (!p) {
    const gone = error instanceof ApiError && error.status === 404;
    return (
      <Screen scroll={false} padded={false}>
        <TopBar title="Page de la semaine" onBack={() => router.back()} />
        <View style={{ padding: gutter, gap: space.lg }}>
          {error ? (
            <>
              <Text tone="muted">{gone ? "Cette page n'est plus disponible." : errorText(error, "ouvrir cette page")}</Text>
              {gone ? null : <Button label="Réessayer" block loading={isFetching} onPress={() => void refetch()} />}
            </>
          ) : (
            <>
              <ActivityIndicator color={color.accent} />
              <Text tone="muted" center>
                Je cherche sa page… Cela peut prendre une minute.
              </Text>
            </>
          )}
        </View>
      </Screen>
    );
  }
  const reply = { learnerId, childName: p.name, queryKey };

  return (
    <Screen scroll={false} padded={false}>
      <TopBar title={`La semaine ${de(p.name)}`} onBack={() => router.back()} />
      <KeyboardScrollView contentContainerStyle={{ padding: gutter, gap: space.md }}>
        <Text tone="muted" size={14}>
          Du {dayLabel(p.week)} au {dayLabel(p.to)}
        </Text>
        {/* Ses mots d'abord ; les chiffres et les badges viennent après. */}
        {p.message ? (
          <Card style={{ gap: space.xs, backgroundColor: color.accent900 }}>
            <Text size={13} tone="muted">
              Son mot pour toi
            </Text>
            <Text heading size={20} weight="semibold">
              « {p.message} »
            </Text>
          </Card>
        ) : null}
        {p.proud.length ? (
          <Card style={{ gap: space.md }}>
            <View style={{ gap: 2 }}>
              <Text weight="medium">Ses fiertés</Text>
              {p.sent ? (
                <Text size={13} tone="muted">
                  Réponds à celles que tu veux.
                </Text>
              ) : null}
            </View>
            {p.proud.map((x, i) => (
              <Entry key={x.day} day={x.day} text={x.text} first={i === 0}>
                {p.sent ? <PrideReplyRow {...reply} kind="proud" day={x.day} pride={x.text} replies={p.replies} /> : null}
              </Entry>
            ))}
          </Card>
        ) : null}
        {p.learned.length ? (
          <Card style={{ gap: space.md }}>
            <Text weight="medium">Dans son journal : « j'ai appris… »</Text>
            {p.learned.map((x, i) => (
              <Entry key={x.day} day={x.day} text={x.text} first={i === 0}>
                {/* Champ absent : serveur pas encore à jour. */}
                {p.sent && p.journalReplies ? <PrideReplyRow {...reply} kind="learned" day={x.day} pride={x.text} replies={p.journalReplies} /> : null}
              </Entry>
            ))}
          </Card>
        ) : null}
        {p.notions.length ? (
          <Card style={{ gap: space.xs }}>
            <Text weight="medium">{p.notions.length > 1 ? `${p.notions.length} notions apprises` : "1 notion apprise"}</Text>
            {p.notions.map((n) => (
              <Text key={n} size={14}>
                ✓ {n}
              </Text>
            ))}
          </Card>
        ) : null}
        {p.activeDays ? (
          <Card style={{ gap: space.md }}>
            <Text weight="medium">{p.activeDays > 1 ? `${p.activeDays} jours de travail` : "1 jour de travail"}</Text>
            {p.days ? <WeekDots week={p.week} days={p.days} /> : null}
            {p.minutes ? (
              <Text size={13} tone="muted">
                {p.minutes > 1 ? `${p.minutes} minutes` : "1 minute"} de révision en tout
              </Text>
            ) : null}
          </Card>
        ) : null}
        {p.badges.length ? (
          <Card style={{ gap: space.md }}>
            <Text weight="medium">{p.badges.length > 1 ? `${p.badges.length} badges gagnés` : "1 badge gagné"}</Text>
            {p.badges.map((b) => (
              <View key={b} style={{ flexDirection: "row", alignItems: "center", gap: space.md }}>
                <View style={{ width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center", backgroundColor: color.accent900, borderWidth: 1.5, borderColor: color.pillar3 }}>
                  <StarIcon size={18} color={color.pillar3} />
                </View>
                <Text size={15} style={{ flex: 1 }}>
                  {b}
                </Text>
              </View>
            ))}
          </Card>
        ) : null}
        {p.sharePath ? (
          <View style={{ gap: space.sm }}>
            <Button label="Partager la page" variant="secondary" block onPress={() => Share.share({ message: `Le journal de fierté ${de(p.name)} : ${API_URL.replace(/\/$/, "")}${p.sharePath}` }).catch(() => undefined)} />
            <Text size={13} tone="muted" center>
              Toute personne qui a le lien peut la lire. Tes réponses n'y sont pas.
            </Text>
          </View>
        ) : null}
      </KeyboardScrollView>
    </Screen>
  );
}
