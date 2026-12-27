import { useState } from "react";
import { View } from "react-native";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "../api/client";
import { errorText } from "../lib/errors";
import { PRIDE_EMOJIS, PRIDE_REPLY_MAX, repliesFor, toggleEmoji, type PrideReply, type ReplyDraft } from "../lib/prideReply";
import { useToastStore } from "../state/toastStore";
import { color, radius, space } from "../theme/tokens";
import { Button } from "./Button";
import { Text } from "./Text";
import { TextField } from "./TextField";
import { Pressable } from "./Touchable";

// Sous une fierté : un émoji part dès qu'on le touche, le petit mot est
// facultatif. Rien n'oblige à répondre à toutes les fiertés.

interface Props {
  learnerId: string;
  childName: string;
  day: string;
  /** La fierté, lue avec chaque bouton par un lecteur d'écran. */
  pride: string;
  replies: PrideReply[] | undefined;
  queryKey: unknown[];
}

export function PrideReplyRow({ learnerId, childName, day, pride, replies, queryKey }: Props) {
  const qc = useQueryClient();
  const { mine, others } = repliesFor(replies, day);
  const saved: ReplyDraft = { emoji: mine?.emoji ?? "", text: mine?.text ?? "" };
  const [draft, setDraft] = useState<string | null>(null);

  const send = useMutation({
    mutationFn: (body: ReplyDraft) => api.put<{ replies: PrideReply[] }>(`/cervelle/learners/${learnerId}/pride/replies/${day}`, body),
    onSuccess: (r) => qc.setQueryData<{ replies?: PrideReply[] }>(queryKey, (old) => (old ? { ...old, replies: r.replies } : old)),
    onError: (e) => useToastStore.getState().show(errorText(e, "envoyer ta réponse")),
  });
  // L'émoji touché s'allume tout de suite, sans attendre le serveur.
  const shown = send.isPending ? send.variables.emoji : saved.emoji;

  return (
    <View style={{ gap: space.sm }}>
      {others.map((r) => (
        <Text key={r.id} size={13} tone="muted">
          {r.name} : {[r.emoji, r.text].filter(Boolean).join(" ")}
        </Text>
      ))}
      <View style={{ flexDirection: "row", gap: 6 }}>
        {PRIDE_EMOJIS.map(({ emoji, label }) => {
          const on = shown === emoji;
          return (
            <Pressable
              key={emoji}
              accessibilityRole="button"
              accessibilityLabel={`${label}, pour « ${pride} »`}
              accessibilityState={{ selected: on, disabled: send.isPending }}
              disabled={send.isPending}
              onPress={() => send.mutate(toggleEmoji(saved, emoji))}
              style={{ flex: 1, maxWidth: 60, minHeight: 44, alignItems: "center", justifyContent: "center", borderRadius: radius.md, borderWidth: on ? 2 : 1, borderColor: on ? color.accent : color.divider, backgroundColor: on ? color.accent900 : color.surface }}
            >
              <Text size={20}>{emoji}</Text>
            </Pressable>
          );
        })}
      </View>
      {draft !== null ? (
        <View style={{ gap: space.sm }}>
          <TextField autoFocus multiline maxLength={PRIDE_REPLY_MAX} value={draft} onChangeText={setDraft} placeholder={`Un petit mot pour ${childName}`} accessibilityLabel={`Ton petit mot pour « ${pride} »`} />
          <View style={{ flexDirection: "row", gap: space.sm }}>
            <Button label="Annuler" variant="ghost" onPress={() => setDraft(null)} />
            <View style={{ flex: 1 }}>
              <Button
                label={saved.text && !draft.trim() ? "Retirer mon mot" : "Envoyer mon mot"}
                variant="primary"
                block
                needsNetwork
                disabled={draft.trim() === saved.text}
                loading={send.isPending}
                onPress={() => send.mutate({ emoji: saved.emoji, text: draft.trim() }, { onSuccess: () => setDraft(null) })}
              />
            </View>
          </View>
        </View>
      ) : (
        <Pressable accessibilityRole="button" onPress={() => setDraft(saved.text)} style={{ minHeight: 44, justifyContent: "center" }}>
          {saved.text ? (
            <Text size={14}>
              Ton mot : « {saved.text} » <Text size={14} tone="accent">Modifier</Text>
            </Text>
          ) : (
            <Text size={14} tone="accent">
              Écrire un petit mot
            </Text>
          )}
        </Pressable>
      )}
      {mine?.seen && draft === null ? (
        <Text size={12} tone="muted">
          {childName} a lu ta réponse.
        </Text>
      ) : null}
    </View>
  );
}
