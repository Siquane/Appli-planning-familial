import { useEffect, useState } from "react";
import { MoreLink } from "../components/MoreLink";
import { PrivateNote } from "../components/PrivateNote";
import { Pressable, hitSlopFor } from "../components/Touchable";
import { Share, View } from "react-native";
import { router } from "expo-router";
import { Text } from "../components/Text";
import { Card } from "../components/Card";
import { Button } from "../components/Button";
import { CalendarIcon, ChartIcon, ShareIcon, ChevronLeftIcon, DocumentIcon, ChevronRightIcon, PlusIcon, ProfileIcon, RecurringIcon, SlidersIcon, SparkleIcon, TargetIcon, WarningIcon } from "../components/icons";
import { useDrifts, useExpenseCategories, useForecast, useMembers, useMonthlyBudget, usePlan, useSavingsGoals, useSplitGroups } from "../hooks/useApi";
import { ProgressRing } from "../components/PlanningParts";
import { useAuthStore } from "../state/authStore";
import { mySide } from "../lib/splits";
import { budgetToCsv, categoryLabel, currentMonth, formatEuros, monthLabel, shiftMonth, shortDay, toDayString } from "../lib/money";
import { color, radius, space } from "../theme/tokens";
import { groupByWeek } from "../lib/expenseWeeks";
import { budgetTrial, hasBudgetPack, trialNotice } from "../lib/premium";
import { syncTrialReminder } from "../lib/notifications";
import { EmptyState } from "../components/Playful";

// « Mon budget » (onglet Budget) : les dépenses du mois, les plafonds par
// catégorie et les outils Budget+ (bilan, épargne, prélèvements, relevés).
export function MonthlyBudgetBody({ onOpenShared }: { onOpenShared?: () => void } = {}) {
  const [month, setMonth] = useState(currentMonth());
  const { data, isLoading } = useMonthlyBudget(month);
  const { options } = useExpenseCategories();
  const { data: members = [] } = useMembers();
  const { data: plan } = usePlan();
  const premium = hasBudgetPack(plan);
  const notice = trialNotice(plan);
  const trial = budgetTrial(plan);
  // Keeps the « trial ends soon » reminder in step with the trial (also after a reinstall).
  useEffect(() => {
    if (plan) syncTrialReminder(trial?.active ? trial.endsAt : null);
  }, [plan, trial?.active, trial?.endsAt]);
  const { data: forecast } = useForecast(premium);
  const { data: drifts = [] } = useDrifts(month, premium);
  const expenses = data?.expenses ?? [];
  const byCategory = data?.byCategory ?? [];
  const monthTotal = byCategory.reduce((n, c) => n + c.totalCents, 0);
  const isCurrent = month === currentMonth();
  const overCount = byCategory.filter((c) => c.limitCents !== null && c.totalCents > c.limitCents).length;
  // L'anneau : la part des plafonds utilisée ; sans plafond, une invitation à en fixer un.
  const capped = byCategory.filter((c) => c.limitCents !== null);
  const capTotal = capped.reduce((n, c) => n + (c.limitCents ?? 0), 0);
  const cappedSpent = capped.reduce((n, c) => n + c.totalCents, 0);
  const { data: goals = [] } = useSavingsGoals(premium);
  const goal = goals.find((g) => g.savedCents < g.targetCents) ?? null;
  const user = useAuthStore((s) => s.user);
  const { data: groups = [] } = useSplitGroups();
  const shared = groups
    .filter((g) => !g.archived)
    .map((g) => ({ group: g.name, ...mySide(g, user ? { name: user.name, memberId: user.childMemberId } : null) }))
    .find((x) => x.tone !== "even") ?? null;

  return (
      <View style={{ gap: space.md }}>
        <View style={{ flexDirection: "row", alignItems: "center" }}>
          <MonthArrow onPress={() => setMonth(shiftMonth(month, -1))} label="Mois précédent">
            <ChevronLeftIcon size={16} color={color.text} />
          </MonthArrow>
          <Pressable style={{ flex: 1 }} onPress={() => setMonth(currentMonth())} disabled={isCurrent} accessibilityLabel={isCurrent ? monthLabel(month) : `${monthLabel(month)}. Revenir au mois en cours`}>
            <Text heading weight="medium" size={17} center>
              {monthLabel(month)}
            </Text>
            {!isCurrent && (
              <Text size={12} tone="faint" center>
                Revenir au mois en cours
              </Text>
            )}
          </Pressable>
          <MonthArrow onPress={() => setMonth(shiftMonth(month, 1))} label="Mois suivant">
            <ChevronRightIcon size={16} color={color.text} />
          </MonthArrow>
        </View>

        <PrivateNote what="budget" />
        {/* Fin d'essai proche : ça presse, l'avis reste en haut. L'offre d'essai, elle, passe en bas de page. */}
        {notice && notice.kind === "ending" && (
          <Pressable onPress={() => router.push("/premium")} accessibilityLabel={notice.text}>
            <Card style={{ gap: space.xs, borderWidth: 1, borderColor: color.accent400 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}>
                <SparkleIcon size={18} color={color.accent400} />
                <Text size={13} weight="medium" tone="accent" style={{ flex: 1 }}>
                  {notice.text}
                </Text>
              </View>
              <MoreLink label="Voir Budget+" />
            </Card>
          </Pressable>
        )}

        <Card bracket style={{ flexDirection: "row", alignItems: "center", gap: space.lg, padding: space.md, borderWidth: 1, borderColor: color.pillar3 + "40" }}>
          {capTotal > 0 ? (
            <ProgressRing done={cappedSpent} total={capTotal} size={76} stroke={7} tint={overCount > 0 ? color.danger : color.pillar3}>
              <Text heading weight="semibold" size={14}>
                {Math.round((cappedSpent / capTotal) * 100)} %
              </Text>
              <Text size={9} tone="faint">
                des plafonds
              </Text>
            </ProgressRing>
          ) : (
            // Sans plafond, un pourcentage se lirait « budget épuisé » : l'anneau invite plutôt à en fixer un.
            <Pressable onPress={() => router.push("/budget-settings")} accessibilityRole="button" accessibilityLabel="Fixer un plafond pour le mois">
              <View style={{ width: 76, height: 76, borderRadius: 38, borderWidth: 2, borderStyle: "dashed", borderColor: color.pillar3, alignItems: "center", justifyContent: "center", gap: 2 }}>
                <PlusIcon size={16} color={color.pillar3} />
                <Text size={10} weight="semibold" center style={{ color: color.pillar3, lineHeight: 12 }}>
                  {"Fixe un\nplafond"}
                </Text>
              </View>
            </Pressable>
          )}
          <View style={{ flex: 1, gap: 2 }}>
            <Text size={12} tone="faint">
              Total du mois · {expenses.length} dépense{expenses.length !== 1 ? "s" : ""}
            </Text>
            <Text heading weight="semibold" size={26} style={{ fontVariant: ["tabular-nums"] }}>
              {formatEuros(data?.totalCents ?? 0)}
            </Text>
            {overCount > 0 ? (
              <Text size={13} tone="danger">
                {overCount === 1 ? "1 plafond dépassé" : `${overCount} plafonds dépassés`}
              </Text>
            ) : capTotal > 0 ? (
              <Text size={13} tone="muted">
                Il reste {formatEuros(Math.max(0, capTotal - cappedSpent))} dans tes plafonds
              </Text>
            ) : null}
          </View>
        </Card>

        <View style={{ flexDirection: "row", gap: space.sm }}>
          <Button
            label="Ajouter une dépense"
            icon={<PlusIcon size={18} color={color.onGradient} />}
            variant="primary"
            style={{ flex: 1 }}
            onPress={() => router.push(`/expense/new?month=${month}`)}
          />
          {/* Réglages : une icône discrète, pour que l'œil aille d'abord sur « Ajouter une dépense ». */}
          <Pressable
            hitSlop={hitSlopFor(44)}
            onPress={() => router.push("/budget-settings")}
            accessibilityRole="button"
            accessibilityLabel="Réglages du budget"
            style={{ width: 44, height: 44, borderRadius: radius.md, borderWidth: 1, borderColor: color.divider, alignItems: "center", justifyContent: "center" }}
          >
            <SlidersIcon size={20} color={color.neutral300} />
          </Pressable>
        </View>
        {byCategory.length > 0 && (
          <View style={{ gap: space.sm }}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "baseline" }}>
              <Text heading weight="semibold" size={16}>
                Par catégorie
              </Text>
              <Text size={12} tone="faint">
                Plafonds
              </Text>
            </View>
            <Card style={{ gap: space.md }}>
              {byCategory.map((c) => {
                const over = c.limitCents !== null && c.totalCents > c.limitCents;
                // Avec un plafond, la barre montre la part utilisée. Sans plafond, elle montre la part du mois,
                // en gris : une barre pleine et colorée se lirait comme « limite atteinte ».
                const capped = c.limitCents !== null;
                const ratio = capped ? c.totalCents / c.limitCents! : monthTotal ? c.totalCents / monthTotal : 0;
                return (
                  <View key={c.category} style={{ gap: space.xs }}>
                    <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                      <Text size={13}>{categoryLabel(options, c.category)}</Text>
                      <Text size={13} weight="medium" tone={over ? "danger" : "text"}>
                        {formatEuros(c.totalCents)}
                        {capped ? (
                          <Text size={13} tone="faint">{` / ${formatEuros(c.limitCents!)}`}</Text>
                        ) : (
                          <Text size={13} tone="faint">{` · ${Math.round(ratio * 100)} %`}</Text>
                        )}
                      </Text>
                    </View>
                    <View style={{ height: 6, borderRadius: radius.sm, backgroundColor: color.neutral800, overflow: "hidden" }}>
                      <View
                        style={{
                          height: 6,
                          borderRadius: radius.sm,
                          backgroundColor: over ? color.danger : capped ? color.pillar3 : color.neutral500,
                          width: `${c.totalCents > 0 ? Math.max(2, Math.min(1, ratio) * 100) : 0}%`,
                        }}
                      />
                    </View>
                    {over && (
                      <Text size={12} tone="danger">
                        Dépassé de {formatEuros(c.totalCents - c.limitCents!)}
                      </Text>
                    )}
                  </View>
                );
              })}
            </Card>
          </View>
        )}

        {premium && isCurrent && forecast && (
          <Card style={{ gap: space.xs }}>
            <Text size={13} tone="muted">
              Prévision de fin de mois
            </Text>
            <Text size={15} weight="medium">
              À ce rythme, environ {formatEuros(roundEuros(forecast.projectedCents))}
            </Text>
            {forecast.upcomingRecurringCents > 0 && (
              <Text size={13} tone="faint">
                Dont {formatEuros(forecast.upcomingRecurringCents)} de dépenses récurrentes encore à venir
              </Text>
            )}
            {forecast.usualCents !== null && (
              <Text size={13} tone={forecast.projectedCents > forecast.usualCents * 1.05 ? "danger" : "faint"}>
                {forecast.projectedCents > forecast.usualCents * 1.05
                  ? `Plus que d'habitude (${formatEuros(roundEuros(forecast.usualCents))} en moyenne)`
                  : `D'habitude : ${formatEuros(roundEuros(forecast.usualCents))} en moyenne`}
              </Text>
            )}
          </Card>
        )}

        {premium && drifts.length > 0 && (
          <Card style={{ gap: space.xs, borderWidth: 1, borderColor: color.accent400 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}>
              <WarningIcon size={18} color={color.accent400} />
              <Text size={15} weight="medium">
                Dépenses en hausse
              </Text>
            </View>
            {drifts.map((d) => (
              <Text key={d.category} size={13} tone="muted">
                {categoryLabel(options, d.category)} : {formatEuros(d.totalCents)}, +{d.increasePct} % (d'habitude {formatEuros(d.averageCents)})
              </Text>
            ))}
            <Text size={12} tone="faint">
              Comparé à la moyenne des 3 mois précédents.
            </Text>
          </Card>
        )}

        {(goal || shared) && (
          <View style={{ gap: space.sm }}>
            {goal && (
              <Pressable onPress={() => router.push("/savings")} accessibilityRole="button" accessibilityLabel={`${goal.name} : ${formatEuros(goal.savedCents)} sur ${formatEuros(goal.targetCents)}`}>
                <Card row style={{ alignItems: "center", gap: space.md, padding: space.md }}>
                  <TargetIcon size={20} color={color.amber} />
                  <View style={{ flex: 1, gap: 4 }}>
                    <Text size={14} weight="medium" numberOfLines={1}>
                      {goal.name}
                    </Text>
                    <Text size={12} tone="faint">
                      {formatEuros(goal.savedCents)} sur {formatEuros(goal.targetCents)}
                    </Text>
                    <View style={{ height: 6, borderRadius: radius.sm, backgroundColor: color.neutral800, overflow: "hidden" }}>
                      <View style={{ height: 6, borderRadius: radius.sm, backgroundColor: color.pillar3, width: `${Math.min(100, Math.round((goal.savedCents / Math.max(1, goal.targetCents)) * 100))}%` }} />
                    </View>
                  </View>
                  <ChevronRightIcon size={14} color={color.neutral500} />
                </Card>
              </Pressable>
            )}
            {shared && onOpenShared && (
              <Pressable onPress={onOpenShared} accessibilityRole="button" accessibilityLabel={`${shared.text}, groupe ${shared.group}. Voir les dépenses partagées`}>
                <Card row style={{ alignItems: "center", gap: space.md, padding: space.md }}>
                  <ProfileIcon size={20} color={color.pillar3} />
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text size={14} weight="medium" numberOfLines={1} style={{ color: shared.tone === "plus" ? color.success : shared.tone === "minus" ? color.danger : color.text }}>
                      {shared.text}
                    </Text>
                    <Text size={12} tone="faint" numberOfLines={1}>
                      Groupe « {shared.group} »
                    </Text>
                  </View>
                  <Text size={12} weight="semibold" style={{ color: color.pillar3 }}>
                    Partagés ›
                  </Text>
                </Card>
              </Pressable>
            )}
          </View>
        )}

        {/* Les outils tiennent sur une rangée d'icônes : visibles d'un coup d'œil sans prendre la moitié de l'écran. */}
        <View style={{ flexDirection: "row", gap: space.xs }} accessibilityRole="toolbar">
          <ToolTile label="Bilan" Icon={ChartIcon} paid={!premium} onPress={() => router.push("/budget-report")} />
          <ToolTile label="Épargne" Icon={TargetIcon} paid={!premium} onPress={() => router.push("/savings")} />
          <ToolTile label="Calendrier" a11y="Calendrier des prélèvements" Icon={CalendarIcon} paid={!premium} onPress={() => router.push(`/debits?month=${month}`)} />
          <ToolTile label="Relevé" a11y="Importer un relevé" Icon={DocumentIcon} paid={!premium} onPress={() => router.push("/statement-import")} />
          {expenses.length > 0 && (
            <ToolTile
              label="Tableur"
              a11y="Exporter le mois en tableur"
              Icon={ShareIcon}
              onPress={() => {
                const csv = budgetToCsv(
                  expenses,
                  (c) => categoryLabel(options, c),
                  (id) => members.find((m) => m.id === id)?.name ?? "",
                );
                Share.share({ title: `Budget ${monthLabel(month)}`, message: csv }).catch(() => {});
              }}
            />
          )}
        </View>


        {!isLoading && expenses.length === 0 && (
          <Card>
            <EmptyState title="Porte-monnaie au repos 💤" detail="Aucune dépense ce mois-ci. Ajoute la première avec « Ajouter une dépense », ou importe un relevé." />
          </Card>
        )}

        {expenses.length > 0 && (
          <View style={{ gap: space.sm }}>
            <Text heading weight="semibold" size={16}>
              Dépenses
            </Text>
            {/* Rangées par semaine : la liste garde des repères quand elle s'allonge. */}
            {groupByWeek(expenses, toDayString(new Date())).map((week) => (
              <View key={week.start} style={{ gap: space.sm }}>
                <Text weight="medium" size={13} tone="muted" style={{ marginTop: space.xs }}>
                  {week.title}
                </Text>
                {week.items.map((e) => {
                  const member = e.memberId ? members.find((m) => m.id === e.memberId) : undefined;
                  const subtitle = [categoryLabel(options, e.category), member?.name, shortDay(e.date)].filter(Boolean).join(" · ");
                  return (
                    <Pressable key={e.id} onPress={() => router.push(`/expense/new?edit=${e.id}&month=${month}`)} accessibilityLabel={`${e.label}, ${formatEuros(e.amountCents)}`}>
                      <Card row style={{ alignItems: "center" }}>
                        <View style={{ flex: 1 }}>
                          <View style={{ flexDirection: "row", alignItems: "center", gap: space.xs }}>
                            <Text size={15} weight="medium" numberOfLines={1} style={{ flexShrink: 1 }}>
                              {e.label}
                            </Text>
                            {e.recurringId && <RecurringIcon size={12} color={color.accent400} />}
                          </View>
                          <Text size={12} tone="faint" numberOfLines={1}>
                            {subtitle}
                          </Text>
                        </View>
                        <Text size={15} weight="medium">
                          {formatEuros(e.amountCents)}
                        </Text>
                      </Card>
                    </Pressable>
                  );
                })}
              </View>
            ))}
          </View>
        )}
        {notice && notice.kind !== "ending" && (
          <Pressable onPress={() => router.push("/premium")} accessibilityLabel={notice.text}>
            <Card style={{ gap: space.xs }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}>
                <SparkleIcon size={18} color={color.accent400} />
                <Text size={13} weight="medium" style={{ flex: 1 }}>
                  {notice.text}
                </Text>
              </View>
              <MoreLink label={notice.kind === "offer" ? "Essayer maintenant" : "Voir Budget+"} />
            </Card>
          </Pressable>
        )}
      </View>
  );
}

function MonthArrow({ onPress, label, children }: { onPress: () => void; label: string; children: React.ReactNode }) {
  return (
    <Pressable hitSlop={hitSlopFor(34)}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={{ width: 34, height: 34, borderRadius: 8, borderWidth: 1, borderColor: color.divider, alignItems: "center", justifyContent: "center" }}
    >
      {children}
    </Pressable>
  );
}

/** A forecast is an estimate: show whole tens of euros. */
function roundEuros(cents: number) {
  return Math.round(cents / 1000) * 1000;
}

/** Un outil Budget(+) : icône et nom court ; « Budget+ » dessous marque une fonction payante. */
function ToolTile({ label, a11y, Icon, paid, onPress }: { label: string; a11y?: string; Icon: (p: { size?: number; color?: string }) => React.ReactNode; paid?: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${a11y ?? label}${paid ? ", avec Budget+" : ""}`}
      style={({ pressed }) => ({ flex: 1, alignItems: "center", gap: 6, paddingVertical: space.sm, borderRadius: radius.md, borderWidth: 1, borderColor: color.divider, backgroundColor: pressed ? color.pressed : "transparent" })}
    >
      <Icon size={20} color={color.pillar3} />
      <Text size={11} weight="medium" center numberOfLines={1}>
        {label}
      </Text>
      {/* Dit en mots ce qui fait partie de Budget+ (une étincelle seule ne se comprenait pas). */}
      <Text size={10} weight="semibold" center numberOfLines={1} style={{ color: paid ? color.accent400 : "transparent" }} accessible={false}>
        Budget+
      </Text>
    </Pressable>
  );
}
