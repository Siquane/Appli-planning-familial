import { ReactNode, useId } from "react";
import { ScrollView, View } from "react-native";
import Svg, { Circle, Defs, LinearGradient, Stop } from "react-native-svg";
import { Pressable } from "./Touchable";
import { Text } from "./Text";
import { Card } from "./Card";
import { MealIcon, StarIcon, WalletIcon } from "./icons";
import { activeScheme, color, gradient, inkOn, mix, radius, space } from "../theme/tokens";
import { starsLabel } from "../lib/stars";

// Pièces du Planning : l'anneau d'avancement, les bulles des membres,
// la carte résumé du haut et le trait de l'heure actuelle.

/** Anneau d'avancement ; sans `tint`, il prend le dégradé du logo. */
export function ProgressRing({
  done,
  total,
  size,
  stroke,
  tint,
  children,
}: {
  done: number;
  total: number;
  size: number;
  stroke: number;
  tint?: string;
  children?: ReactNode;
}) {
  const id = `r${useId().replace(/:/g, "")}`;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const ratio = total ? Math.min(1, done / total) : 0;
  return (
    <View
      style={{
        width: size,
        height: size,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <Svg width={size} height={size} style={{ position: "absolute", transform: [{ rotate: "-90deg" }] }}>
        <Defs>
          <LinearGradient id={id} x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={gradient[0]} />
            <Stop offset="1" stopColor={gradient[gradient.length - 1]} />
          </LinearGradient>
        </Defs>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={color.neutral800} strokeWidth={stroke} fill="none" />
        {ratio > 0 && (
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            stroke={tint ?? `url(#${id})`}
            strokeWidth={stroke}
            fill="none"
            strokeLinecap="round"
            strokeDasharray={`${c * ratio} ${c}`}
          />
        )}
      </Svg>
      {children}
    </View>
  );
}

export interface Bubble {
  id: string;
  label: string;
  initial: string;
  tint: string;
  done: number;
  total: number;
}

/**
 * Une bulle par membre, centrées sous la carte du haut ; toucher une bulle montre son
 * planning, la toucher encore revient à toute la famille. « Tous » n'a plus de
 * bulle à lui : c'est le grand anneau de la carte.
 */
export function MemberBubbles({ bubbles, selectedId, onSelect }: { bubbles: Bubble[]; selectedId: string | null; onSelect: (id: string | null) => void }) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      // flexGrow : centrées tant qu'elles tiennent, défilables sinon. La marge laisse voir le halo.
      contentContainerStyle={{ flexGrow: 1, justifyContent: "center", gap: space.md, padding: space.sm }}
      accessibilityRole="tablist"
    >
      {bubbles.map((b) => {
        const selected = selectedId === b.id;
        return (
          <Pressable
            key={b.id}
            onPress={() => onSelect(selected ? null : b.id)}
            hitSlop={6}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            accessibilityLabel={`${b.label}, ${b.done} sur ${b.total} à cocher`}
            style={{ flexDirection: "row", alignItems: "center", gap: 6 }}
          >
            <ProgressRing done={b.done} total={b.total} size={36} stroke={3} tint={b.tint}>
              <View
                style={[
                  bubbleIn,
                  {
                    backgroundColor: selected ? b.tint + "4D" : mix(b.tint, color.surface, activeScheme() === "light" ? 0.28 : 0.12),
                    ...(selected ? { boxShadow: `0 0 10px ${b.tint}80` } : null),
                  },
                ]}
              >
                <Text heading weight="semibold" size={13} style={{ color: selected ? color.text : inkOn(b.tint) }}>
                  {b.initial}
                </Text>
              </View>
            </ProgressRing>
            <Text size={12} weight={selected ? "semibold" : "regular"} tone={selected ? "text" : "faint"} numberOfLines={1}>
              {b.done}/{b.total}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const bubbleIn = {
  width: 28,
  height: 28,
  borderRadius: 14,
  alignItems: "center",
  justifyContent: "center",
} as const;

/** Carte du haut : la famille (repas du soir, budget) ou une personne (encouragement, étoiles). */
export function PlanningHero({
  done,
  total,
  tint,
  title,
  lines,
  onRingPress,
}: {
  done: number;
  total: number;
  /** Couleur de la personne choisie ; sans elle, le dégradé du logo. */
  tint?: string;
  title: string;
  lines: {
    kind: "meal" | "budget" | "stars" | "plain";
    text: string;
    danger?: boolean;
    onPress?: () => void;
  }[];
  /** Toucher l'anneau revient à toute la famille (quand une personne est choisie). */
  onRingPress?: () => void;
}) {
  const ring = (
    <ProgressRing done={done} total={total} size={70} stroke={7} tint={tint}>
      {/* École et Travail ne se cochent pas : l'anneau ne compte que les tâches à cocher. */}
      <View
        accessible
        accessibilityLabel={`${done} tâche${done > 1 ? "s" : ""} faite${done > 1 ? "s" : ""} sur ${total} à cocher`}
        style={{ alignItems: "center" }}
      >
        <Text heading weight="semibold" size={17}>
          {done}/{total}
        </Text>
        <Text size={11} tone="faint">
          {total > 1 ? "faites" : "faite"}
        </Text>
      </View>
    </ProgressRing>
  );
  return (
    <Card
      bracket
      style={{
        borderWidth: 1,
        borderColor: (tint ?? color.accent) + "40",
      }}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: space.md }}>
        {onRingPress ? (
          <Pressable onPress={onRingPress} accessibilityRole="button" accessibilityLabel="Revenir à toute la famille">
            {ring}
          </Pressable>
        ) : (
          ring
        )}
        <View style={{ flex: 1, gap: 2 }}>
          <Text heading weight="semibold" size={16}>
            {title}
          </Text>
          {lines.map((l, i) => {
            const icon =
              l.kind === "meal" ? (
                <MealIcon size={14} color={color.pillar2} />
              ) : l.kind === "budget" ? (
                <WalletIcon size={14} color={l.danger ? color.danger : color.pillar3} />
              ) : l.kind === "stars" ? (
                <StarIcon size={14} color={color.amber} />
              ) : null;
            const row = (
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: space.xs,
                }}
              >
                {icon}
                <Text
                  size={13}
                  numberOfLines={1}
                  style={{
                    flex: 1,
                    color: l.danger ? color.danger : l.kind === "stars" ? color.amber : l.kind === "plain" ? color.neutral500 : color.text,
                  }}
                >
                  {l.text}
                </Text>
              </View>
            );
            return l.onPress ? (
              <Pressable
                key={i}
                onPress={l.onPress}
                accessibilityRole="button"
                // Deux lignes l'une sous l'autre : chacune s'étend du côté libre.
                hitSlop={{ top: i === 0 ? 16 : 0, bottom: i === lines.length - 1 ? 16 : 0 }}
                style={{ minHeight: 28, justifyContent: "center" }}
              >
                {row}
              </Pressable>
            ) : (
              <View key={i}>{row}</View>
            );
          })}
        </View>
      </View>
    </Card>
  );
}

export const starsLine = (n: number, today: boolean) =>
  n > 0 ? `${starsLabel(n)} à gagner ${today ? "aujourd'hui" : "ce jour-là"}` : "Toutes les étoiles sont gagnées !";

/** Trait lumineux de l'heure actuelle, entre les tâches. */
export function NowLine({ time }: { time: string }) {
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: space.sm,
        marginVertical: -2,
      }}
      accessibilityLabel={`Il est ${time}`}
    >
      <Text mono size={11} weight="semibold" style={{ color: color.accent }}>
        {time}
      </Text>
      <View
        style={{
          flex: 1,
          height: 2,
          borderRadius: radius.sm,
          backgroundColor: color.accent,
          boxShadow: `0 0 8px ${color.accent}`,
        }}
      >
        <View
          style={{
            position: "absolute",
            left: -4,
            top: -3,
            width: 8,
            height: 8,
            borderRadius: 4,
            backgroundColor: color.accent,
          }}
        />
      </View>
    </View>
  );
}
