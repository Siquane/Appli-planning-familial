import { router, type Href } from "expo-router";
import { Pressable } from "./Touchable";
import { Text } from "./Text";

// Lien des écrans de connexion (« Créer un compte », « Mot de passe oublié ? ») :
// un petit texte, mais 44 px à toucher.
export function AuthLink({ href, label }: { href: Href; label: string }) {
  return (
    <Pressable onPress={() => router.navigate(href)} accessibilityRole="link" hitSlop={12}>
      <Text tone="accent" size={13} weight="medium">
        {label}
      </Text>
    </Pressable>
  );
}
