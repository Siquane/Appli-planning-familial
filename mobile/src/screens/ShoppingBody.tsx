import { useState } from "react";
import { Pressable, hitSlopFor } from "../components/Touchable";
import { TextInput, View } from "react-native";
import { Text, scaled } from "../components/Text";
import { Card } from "../components/Card";
import { Button } from "../components/Button";
import { CheckIcon, CloseIcon, PlusIcon } from "../components/icons";
import { useAddShoppingItem, useClearCheckedShopping, useDeleteShoppingItem, useShoppingFromMenu, useShoppingList, useToggleShoppingItem } from "../hooks/useApi";
import { useToastStore } from "../state/toastStore";
import { fromMenuMessage } from "../lib/shopping";
import { weekTitle } from "../lib/appointments";
import { useMenuWeek } from "../state/menuWeekStore";
import { color, font, radius, space } from "../theme/tokens";
import { errorText } from "../lib/errors";
import { EmptyState } from "../components/Playful";

const toast = (m: string) => useToastStore.getState().show(m);

/** « de cette semaine », « de la semaine prochaine », « de la semaine du 30 nov. »… */
const menuOfWeek = (title: string) => (title === "Cette semaine" ? "de cette semaine" : `de la ${title.charAt(0).toLowerCase()}${title.slice(1)}`);

/** Shopping list, shown in the « Repas » tab. */
export function ShoppingBody() {
  const { data: items = [], isLoading } = useShoppingList();
  const add = useAddShoppingItem();
  const toggle = useToggleShoppingItem();
  const remove = useDeleteShoppingItem();
  const fromMenu = useShoppingFromMenu();
  // Les ingrédients du menu de la semaine affichée dans Repas.
  const week = useMenuWeek();
  const clearChecked = useClearCheckedShopping();
  const [label, setLabel] = useState("");

  const toBuy = items.filter((i) => !i.checked);
  const inBasket = items.filter((i) => i.checked);

  function onAdd() {
    const value = label.trim();
    if (!value) return;
    add.mutate(value, { onSuccess: () => setLabel(""), onError: (e) => toast(errorText(e, "mettre à jour la liste")) });
  }

  function onFromMenu() {
    fromMenu.mutate(week, {
      onSuccess: (r) => toast(fromMenuMessage(r.added, r.withoutIngredients)),
      onError: (e) => toast(errorText(e, "mettre à jour la liste")),
    });
  }

  return (
    <View style={{ gap: space.sm }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}>
        <TextInput
          value={label}
          onChangeText={setLabel}
          onSubmitEditing={onAdd}
          returnKeyType="done"
          placeholder="Ajouter un article…"
          accessibilityLabel="Article à ajouter à la liste"
          placeholderTextColor={color.neutral500}
          style={{
            flex: 1,
            // Sans minWidth 0, le champ garde sa largeur « naturelle » et pousse « Ajouter » hors de l'écran.
            minWidth: 0,
            color: color.text,
            fontFamily: font.body,
            fontSize: scaled(15),
            minHeight: 44,
            paddingVertical: space.sm,
            paddingHorizontal: space.md,
            borderRadius: radius.md,
            backgroundColor: color.surface,
            borderWidth: 1,
            borderColor: color.divider,
          }}
        />
        <Button label="Ajouter" variant="secondary" onPress={onAdd} disabled={!label.trim()} loading={add.isPending} />
      </View>

      {/* Raccourci discret : une ligne, à gauche, sous le champ (il ne doit pas peser plus que la liste). */}
      <Pressable
        onPress={fromMenu.isPending ? undefined : onFromMenu}
        accessibilityRole="button"
        accessibilityState={{ busy: fromMenu.isPending }}
        hitSlop={8}
        style={{ flexDirection: "row", alignItems: "center", gap: space.xs, alignSelf: "flex-start", paddingVertical: space.xs }}
      >
        <PlusIcon size={14} color={color.accent} />
        <Text size={14} weight="medium" tone="accent" numberOfLines={1}>
          {fromMenu.isPending ? "Ajout des ingrédients…" : `Ingrédients du menu ${menuOfWeek(weekTitle(week))}`}
        </Text>
      </Pressable>

      {!isLoading && items.length === 0 && (
        <Card>
          <EmptyState title="Panier vide 🧺" detail="Ajoute des articles, ou les ingrédients du menu de la semaine en un geste." />
        </Card>
      )}

      {toBuy.length > 0 && (
        <Card style={{ gap: 0 }}>
          {toBuy.map((item, i) => (
            <Row key={item.id} label={item.label} checked={false} first={i === 0} onToggle={() => toggle.mutate({ id: item.id, checked: true })} onRemove={() => remove.mutate(item.id)} />
          ))}
        </Card>
      )}

      {inBasket.length > 0 && (
        <View style={{ gap: space.sm }}>
          <View style={{ flexDirection: "row", alignItems: "center" }}>
            <Text heading weight="semibold" size={16} style={{ flex: 1 }}>
              Dans le panier ({inBasket.length})
            </Text>
            <Button label="Vider" variant="ghost" style={{ marginRight: -space.sm * 1.2 }} onPress={() => clearChecked.mutate()} loading={clearChecked.isPending} />
          </View>
          <Card style={{ gap: 0 }}>
            {inBasket.map((item, i) => (
              <Row key={item.id} label={item.label} checked first={i === 0} onToggle={() => toggle.mutate({ id: item.id, checked: false })} onRemove={() => remove.mutate(item.id)} />
            ))}
          </Card>
        </View>
      )}
    </View>
  );
}

function Row({ label, checked, first, onToggle, onRemove }: { label: string; checked: boolean; first: boolean; onToggle: () => void; onRemove: () => void }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", borderTopWidth: first ? 0 : 1, borderTopColor: color.divider }}>
      <Pressable
        onPress={onToggle}
        accessibilityRole="checkbox"
        accessibilityState={{ checked }}
        accessibilityLabel={label}
        style={{ flex: 1, minHeight: 44, flexDirection: "row", alignItems: "center", gap: space.sm, paddingVertical: space.sm }}
      >
        <View
          style={{
            width: 22,
            height: 22,
            borderRadius: 6,
            borderWidth: 1.5,
            borderColor: checked ? color.pillar2 : color.neutral600,
            backgroundColor: checked ? color.pillar2 : "transparent",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          {checked && <CheckIcon size={14} color={color.bg} />}
        </View>
        <Text size={15} tone={checked ? "faint" : "text"} style={checked ? { textDecorationLine: "line-through" } : undefined}>
          {label}
        </Text>
      </Pressable>
      <Pressable hitSlop={hitSlopFor(26)} onPress={onRemove} accessibilityLabel={`Retirer ${label}`} style={{ paddingVertical: space.sm, paddingLeft: space.sm }}>
        <CloseIcon size={14} color={color.neutral500} />
      </Pressable>
    </View>
  );
}
