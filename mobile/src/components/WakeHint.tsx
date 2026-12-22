import { useSlowHint } from "../hooks/useSlowHint";
import { Text } from "./Text";

/**
 * Explique une attente due au réveil du serveur : un premier message après
 * 5 secondes, un deuxième après 30 secondes pour rassurer.
 */
export function WakeHint({ active, tone = "muted" }: { active: boolean; tone?: "muted" | "faint" }) {
  const slow = useSlowHint(active);
  const verySlow = useSlowHint(active, 30_000);
  if (!slow) return null;
  return (
    <Text tone={tone} size={13} center>
      {verySlow
        ? "C'est un peu long, mais c'est normal. Reste ici, ça continue tout seul."
        : "Passerelle se réveille, ça peut prendre jusqu'à une minute…"}
    </Text>
  );
}
