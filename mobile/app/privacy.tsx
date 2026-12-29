import { useState } from "react";
import { Alert, Linking, View } from "react-native";
import { router } from "expo-router";
import { KeyboardScrollView } from "../src/components/KeyboardScrollView";
import { Screen } from "../src/components/Screen";
import { Text } from "../src/components/Text";
import { Card } from "../src/components/Card";
import { Button } from "../src/components/Button";
import { TextField } from "../src/components/TextField";
import { TopBar } from "../src/components/TopBar";
import { Accordion } from "../src/components/Accordion";
import { useFoodConsent, useSetFoodConsent } from "../src/hooks/useApi";
import { useAuthStore } from "../src/state/authStore";
import { deleteAccount, sendDeleteCode, type DeleteProof } from "../src/lib/account";
import { useIsChildAccount } from "../src/state/authStore";
import { ApiError } from "../src/api/client";
import { useToastStore } from "../src/state/toastStore";
import { space, gutter } from "../src/theme/tokens";
import { errorText } from "../src/lib/errors";
import { HeirPickerModal } from "../src/components/HeirPickerModal";
import { parseHeirs, type HeirChoice } from "../src/lib/family";

function Section({ title, children }: { title: string; children: string }) {
  return (
    <View style={{ gap: space.xs }}>
      <Text size={13} weight="medium">
        {title}
      </Text>
      <Text size={13} tone="muted">
        {children}
      </Text>
    </View>
  );
}

/** Public privacy policy page (also the URL given to the Play Store). */
export const PRIVACY_POLICY_URL = "https://claude.ai/artifact/6q5yK3yYE2SmCnZAMqDxmv";

// What Passerelle stores, where it goes, and the user's rights (RGPD): withdraw
// the health-data consent, delete the account.
export default function PrivacyScreen() {
  const isChild = useIsChildAccount();
  const { data: consentedAt } = useFoodConsent();
  const setConsent = useSetFoodConsent();
  const [password, setPassword] = useState("");
  // Compte sans mot de passe (créé par code e-mail) : confirmation par un code reçu.
  const [byCode, setByCode] = useState(false);
  const [code, setCode] = useState("");
  const [sendingCode, setSendingCode] = useState(false);
  const email = useAuthStore((s) => s.user?.email);
  const proof: DeleteProof = byCode ? { emailCode: code.trim() } : { password };
  const canConfirm = byCode ? /^\d{6}$/.test(code.trim()) : !!password;

  async function onSendCode() {
    if (!email) return;
    setSendingCode(true);
    try {
      await sendDeleteCode(email);
      setByCode(true);
      useToastStore.getState().show(`Code envoyé à ${email}.`);
    } catch (e) {
      useToastStore.getState().show(errorText(e, "envoyer le code"));
    } finally {
      setSendingCode(false);
    }
  }
  // Several adults could take the family over: the owner chooses (see HeirPickerModal).
  const [heirChoices, setHeirChoices] = useState<HeirChoice[] | null>(null);
  const [deleting, setDeleting] = useState(false);

  function onWithdraw() {
    Alert.alert(
      "Retirer ton accord ?",
      "Les régimes, allergies et aliments à limiter de tous les membres seront effacés. Les autres préférences (plats aimés, cantine…) sont gardées.",
      [
        { text: "Annuler", style: "cancel" },
        {
          text: "Retirer et effacer",
          style: "destructive",
          onPress: () =>
            setConsent.mutate(false, {
              onSuccess: () => useToastStore.getState().show("Accord retiré, données de santé effacées."),
              onError: (e) => useToastStore.getState().show(errorText(e, "mettre à jour ce réglage")),
            }),
        },
      ],
    );
  }

  async function deleteForGood(heirId?: string) {
    setDeleting(true);
    try {
      await deleteAccount(proof, true, heirId);
      router.replace("/");
    } catch (err) {
      useToastStore.getState().show(errorText(err, "supprimer le compte"));
    } finally {
      setDeleting(false);
    }
  }

  function onDelete() {
    Alert.alert(
      "Supprimer ton compte ?",
      "Tout sera effacé définitivement : membres, tâches, recettes, menus, budget, documents. Si d'autres comptes partagent ta famille, un adulte pourra la reprendre : on te le dira avant. Un abonnement Play Store éventuel est à annuler dans le Play Store.",
      [
        { text: "Annuler", style: "cancel" },
        {
          text: "Supprimer définitivement",
          style: "destructive",
          onPress: async () => {
            setDeleting(true);
            try {
              await deleteAccount(proof);
              router.replace("/");
            } catch (e) {
              if (e instanceof ApiError && e.code === "family_has_members") {
                // Other accounts use this family: say so and ask again before deleting for everyone.
                setDeleting(false);
                const heirs = parseHeirs(e.details);
                if (heirs.length > 1) {
                  setHeirChoices(heirs);
                  return;
                }
                const handedOver = !!(e.details as { heir?: string | null } | undefined)?.heir;
                Alert.alert(handedOver ? "Confier la famille avant de partir" : "D'autres comptes utilisent cette famille", e.message, [
                  { text: "Annuler", style: "cancel" },
                  {
                    text: handedOver ? "Confier et supprimer mon compte" : "Supprimer mon compte",
                    style: "destructive",
                    onPress: async () => {
                      setDeleting(true);
                      try {
                        await deleteAccount(proof, true);
                        router.replace("/");
                      } catch (err) {
                        useToastStore.getState().show(errorText(err, "supprimer le compte"));
                      } finally {
                        setDeleting(false);
                      }
                    },
                  },
                ]);
                return;
              }
              useToastStore.getState().show(errorText(e, "supprimer le compte"));
            } finally {
              setDeleting(false);
            }
          },
        },
      ],
    );
  }

  return (
    <Screen scroll={false} padded={false}>
      <TopBar title="Confidentialité" onBack={() => router.back()} />
      <KeyboardScrollView contentContainerStyle={{ padding: gutter, gap: space.md }} showsVerticalScrollIndicator={false}>
        <Accordion title="Ce que Passerelle enregistre" defaultOpen>
          <Section title="Tes données">
            Compte (e-mail, prénom, mot de passe chiffré), membres de la famille, tâches, recettes, menus, liste de courses, notes, budget, documents, et les préférences repas de chaque membre.
          </Section>
          <Section title="Relevés bancaires (Budget+)">
            Le PDF est lu par notre serveur le temps de l'analyse, puis oublié : jamais enregistré, jamais envoyé à Claude ni à une autre entreprise. Seules les dépenses que tu coches sont gardées, avec les catégories que tu corriges pour les retenir au prochain import.
          </Section>
          <Section title="Où">
            Base de données en Europe (Neon, Francfort), serveur Render, fichiers chez Cloudflare R2 (privés, liens temporaires). Les e-mails de mot de passe oublié passent par Brevo.
          </Section>
          <Section title="Calendrier du téléphone">
            Si tu le connectes (Mon profil), ton planning est copié dans un calendrier « Passerelle » de ton téléphone, et les rendez-vous du téléphone s'affichent dans ton Planning. Ils restent sur ce téléphone : rien n'est envoyé à notre serveur ni montré à ta famille.
          </Section>
          <Section title="Alertes de la famille">
            Pour te prévenir quand quelqu'un d'autre modifie le planning, les repas ou les courses, nous gardons un identifiant de notification de ton téléphone (fourni par Expo et Google Firebase). Le message contient seulement le prénom et ce qui a changé. L'identifiant est effacé à la déconnexion ; l'interrupteur est dans Notifications.
          </Section>
          <Section title="Erreurs de l'appli">
            En cas de plantage, un rapport technique est envoyé à Sentry (serveurs en Europe), sans données personnelles.
          </Section>
        </Accordion>

        <Accordion title="Partage en famille">
          <Section title="Qui voit quoi">
            Avec un code famille, d'autres personnes (dès 15 ans) ont leur propre compte autour de la même famille. Profil Complet : tout est partagé. Profil Planning : le planning, les repas, les courses, les recettes et les notes « Famille » sont partagés ; le budget, les documents et les notes « Perso » restent personnels. Enfants de 8 à 14 ans : leur accès est créé par un parent depuis leur fiche, ce qui vaut accord parental ; ils se connectent avec un code, sans e-mail ni mot de passe, partagent le planning et ont leur propre budget et leurs propres documents, que les parents peuvent voir. Un parent peut supprimer cet accès à tout moment, avec ce qu'il contient.
          </Section>
          <Section title="Santé et régimes">
            Les régimes et allergies enregistrés avec ton accord sont visibles de tous les comptes de la famille.
          </Section>
          <Section title="Partir ou retirer">
            Le créateur peut retirer un compte et chacun peut quitter la famille : le compte reste, sans les données partagées. Si le créateur supprime son compte, un adulte de la famille peut la reprendre avec ses données ; sinon le planning partagé est effacé. Dans tous les cas chacun est prévenu et garde son compte et ses données personnelles.
          </Section>
        </Accordion>

        <Accordion title="Ce qui est envoyé à Claude">
          <Section title="Seulement quand tu génères des menus">
            Tes réponses aux questions (régimes, temps de cuisine, envies…), les titres de tes recettes, les repas déjà prévus de la semaine, et les préférences de chaque membre.
          </Section>
          <Section title="Sans prénom">
            Les membres sont désignés « Adulte 1 », « Enfant 2 »… avec leur âge. Aucun prénom, e-mail ni genre n'est transmis.
          </Section>
          <Section title="Chez Anthropic">
            Claude est fourni par Anthropic (États-Unis). Les données envoyées par l'API ne servent pas à entraîner ses modèles et ne sont gardées que peu de temps.
          </Section>
        </Accordion>

        {!isChild && <Card style={{ gap: space.sm }}>
          <Text heading weight="semibold" size={16}>
            Données de santé et régimes
          </Text>
          <Text size={13} tone="muted">
            {consentedAt
              ? `Accord donné le ${new Date(consentedAt).toLocaleDateString("fr-FR")}. Les régimes, allergies et aliments à limiter des membres peuvent être enregistrés.`
              : "Pas d'accord donné : les régimes, allergies et aliments à limiter ne sont pas enregistrés. Tu peux le donner depuis la fiche d'un membre (onglet Famille, rubrique Repas)."}
          </Text>
          {consentedAt ? <Button label="Retirer mon accord et effacer ces données" variant="danger" block loading={setConsent.isPending} onPress={onWithdraw} /> : null}
        </Card>}

        <Button label="Lire la politique de confidentialité complète" variant="ghost" block onPress={() => Linking.openURL(PRIVACY_POLICY_URL).catch(() => {})} />

        <Card style={{ gap: space.sm }}>
          <Text heading weight="semibold" size={16}>
            Tes droits
          </Text>
          <Text size={13} tone="muted">
            Tu peux modifier ou supprimer chaque information depuis l'appli (fiche d'un membre, recettes, documents…), ou supprimer tout ton compte ci-dessous.
          </Text>
        </Card>

        {isChild ? (
          <Card style={{ gap: space.sm }}>
            <Text heading weight="semibold" size={16}>
              Supprimer mon accès
            </Text>
            <Text size={13} tone="muted">
              Ton accès a été créé par un parent. Pour le supprimer, avec ton budget et tes documents, demande-lui : Famille → ta fiche → « Supprimer l'accès ».
            </Text>
          </Card>
        ) : (
        <Accordion title="Supprimer mon compte">
          <Text size={13} tone="muted">
            Efface définitivement tes données. Si d'autres comptes partagent ta famille, un adulte peut la reprendre avant ton départ. {byCode ? "Saisis le code reçu par e-mail pour confirmer." : "Saisis ton mot de passe pour confirmer."}
          </Text>
          {byCode ? (
            <TextField label="Code reçu par e-mail" value={code} onChangeText={setCode} keyboardType="number-pad" maxLength={6} placeholder="123456" />
          ) : (
            <TextField label="Mot de passe" value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none" />
          )}
          <Button label="Supprimer mon compte" variant="danger" block loading={deleting} disabled={!canConfirm} onPress={onDelete} />
          {byCode ? (
            <Button label="Utiliser mon mot de passe" variant="ghost" block onPress={() => setByCode(false)} />
          ) : (
            <Button label="Pas de mot de passe ? Recevoir un code par e-mail" variant="ghost" block loading={sendingCode} onPress={onSendCode} />
          )}
        </Accordion>
        )}
      </KeyboardScrollView>
      {heirChoices ? (
        <HeirPickerModal
          heirs={heirChoices}
          busy={deleting}
          onCancel={() => setHeirChoices(null)}
          onConfirm={async (id) => {
            await deleteForGood(id);
            setHeirChoices(null);
          }}
        />
      ) : null}
    </Screen>
  );
}
