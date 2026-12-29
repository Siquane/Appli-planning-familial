import { StyleSheet, View, ViewProps, ViewStyle } from "react-native";
import { color, radius, space } from "../theme/tokens";

interface Props extends ViewProps {
  row?: boolean;
  gap?: number;
  padded?: boolean;
  bracket?: boolean;
  bg?: string;
  style?: ViewStyle | ViewStyle[];
}

// The Nocturne .card surface. The cyan "reticle" corners (`bracket`) mark only
// the one card each screen puts forward (summary, tonight's meal, month total):
// on every card they read as noise.
export function Card({ row, gap = space.sm, padded = true, bracket = false, bg = color.surface, style, children, ...rest }: Props) {
  // Le contour prend sa place sur la marge : le contenu reste aligné avec les cartes sans contour.
  const border = Number(StyleSheet.flatten(style)?.borderWidth ?? 0);
  return (
    <View
      style={[
        {
          flexDirection: row ? "row" : "column",
          gap,
          padding: padded ? space.md - border : 0,
          borderRadius: radius.md,
          backgroundColor: bg,
        },
        style,
      ]}
      {...rest}
    >
      {children}
      {bracket && (
        <>
          <View pointerEvents="none" style={[cornerBase, { top: -1, left: -1, borderTopWidth: 1.5, borderLeftWidth: 1.5 }]} />
          <View pointerEvents="none" style={[cornerBase, { bottom: -1, right: -1, borderBottomWidth: 1.5, borderRightWidth: 1.5 }]} />
        </>
      )}
    </View>
  );
}

const cornerBase: ViewStyle = {
  position: "absolute",
  width: 9,
  height: 9,
  get borderColor() { return color.accent; },
  opacity: 0.65,
};
