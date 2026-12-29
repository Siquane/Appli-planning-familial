import { useState } from "react";
import { View } from "react-native";
import { router } from "expo-router";
import { Screen } from "../../src/components/Screen";
import { Text } from "../../src/components/Text";
import { TextField } from "../../src/components/TextField";
import { Button } from "../../src/components/Button";
import { AuthLink } from "../../src/components/AuthLink";
import { PasserelleArch } from "../../src/components/Brand";
import { useAuthStore } from "../../src/state/authStore";
import { WakeHint } from "../../src/components/WakeHint";
import { color, space } from "../../src/theme/tokens";
import { errorText } from "../../src/lib/errors";

export default function LoginScreen() {
  const signIn = useAuthStore((s) => s.signIn);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit() {
    setError(null);
    setLoading(true);
    try {
      await signIn(email.trim(), password);
      router.replace("/");
    } catch (e) {
      setError(errorText(e, "te connecter"));
    } finally {
      setLoading(false);
    }
  }

  return (
    <Screen keyboard style={{ justifyContent: "center", gap: space.lg }}>
      <View style={{ gap: space.xs }}>
        {/* Première impression : l'arche aux 4 anneaux au-dessus du nom. */}
        <View style={{ marginBottom: space.sm }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <PasserelleArch width={88} />
        </View>
        <Text heading weight="semibold" size={28}>
          Passerelle
        </Text>
        <Text tone="muted" size={15}>
          Toute la famille organisée au même endroit.
        </Text>
      </View>

      <View style={{ gap: space.sm }}>
        <TextField label="Adresse e-mail" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" placeholder="toi@exemple.fr" />
        <TextField label="Mot de passe" value={password} onChangeText={setPassword} secureTextEntry placeholder="••••••••" />
        <View style={{ alignItems: "flex-end" }}>
          <AuthLink href={{ pathname: "/(auth)/forgot-password", params: email.trim() ? { email: email.trim() } : {} }} label="Mot de passe oublié ?" />
        </View>
        {error && (
          <Text tone="danger" size={13}>
            {error}
          </Text>
        )}
        <Button label="Se connecter" variant="primary" block onPress={onSubmit} loading={loading} disabled={!email || !password} />
        <WakeHint active={loading} />
      </View>

      <View style={{ flexDirection: "row", justifyContent: "center", gap: space.sm }}>
        <Text tone="muted" size={13}>
          Pas encore de compte ?
        </Text>
        <AuthLink href="/(auth)/signup" label="Créer un compte" />
      </View>

      {/* Un ado (15 ans et plus) invité par un parent : création de compte avec le champ du code déjà ouvert. */}
      <View style={{ flexDirection: "row", justifyContent: "center", gap: space.sm }}>
        <Text tone="muted" size={13}>
          Tu as un code famille ?
        </Text>
        <AuthLink href={{ pathname: "/(auth)/signup", params: { code: "1" } }} label="Rejoindre une famille" />
      </View>

      {/* Moins de 15 ans : l'accès est créé par un parent, avec un code. */}
      <View style={{ flexDirection: "row", justifyContent: "center", gap: space.sm }}>
        <Text tone="muted" size={13}>
          Moins de 15 ans ?
        </Text>
        <AuthLink href="/(auth)/child-code" label="J'ai un code enfant" />
      </View>
    </Screen>
  );
}
