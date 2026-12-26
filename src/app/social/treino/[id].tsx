// Treino da Matilha: mapa, números, splits, uivos e comentários.
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { ActivityIndicator, Alert, KeyboardAvoidingView, Pressable, ScrollView, View } from "react-native";

import { Text, TextInput } from "@/components/Text";
import { KmPaceBars } from "@/components/charts";
import { RouteMap } from "@/components/RouteMap";
import { askBlock, askReport } from "@/components/moderation";
import { Avatar, HowlButton } from "@/components/social";
import { Card, Icon, Label, Row, Stat } from "@/components/ui";
import { fmtDuration, fmtKm, fmtPace, fmtSpeed, paceFrom } from "@/lib/geo";
import {
  addComment,
  cloudActivity,
  commentsOf,
  deleteComment,
  kudosOf,
  localFromCloud,
  myId,
  useAsync,
} from "@/lib/social";
import { C, F, R, S } from "@/lib/theme";
import { isPaceType, typeIcon, typeLabel } from "@/lib/types";
import { fmtDate } from "@/lib/useData";

function ago(iso: string) {
  const m = Math.round((Date.now() - Date.parse(iso)) / 60000);
  if (m < 1) return "agora";
  if (m < 60) return `${m} min`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h`;
  return `${Math.round(h / 24)} d`;
}

export default function TreinoMatilha() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const act = useAsync(
    async () => ({ a: await cloudActivity(id), me: await myId() }),
    [id],
  );
  const comments = useAsync(() => commentsOf(id), [id]);
  const howls = useAsync(() => kudosOf(id), [id]);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);

  if (act.loading && !act.data)
    return (
      <ActivityIndicator
        color={C.neon}
        style={{ flex: 1, backgroundColor: C.bg }}
      />
    );
  const a = act.data?.a;
  if (!a)
    return (
      <Text
        style={{
          flex: 1,
          backgroundColor: C.bg,
          color: C.muted,
          padding: S.md,
        }}
      >
        Treino não encontrado ou privado.
      </Text>
    );
  const me = act.data?.me;
  const mine = a.user_id === me;
  const local = mine ? localFromCloud(a.id) : null;
  const paceType = isPaceType(a.type);
  const splits = (a.splits ?? [])
    .filter((s) => s.time > 0)
    .map((s) => ({ km: s.km, pace: s.time }));

  const send = async () => {
    if (!text.trim() || sending) return;
    setSending(true);
    try {
      await addComment(id, text);
      setText("");
      comments.reload();
    } catch (e) {
      Alert.alert("Não foi possível comentar", (e as Error).message);
    } finally {
      setSending(false);
    }
  };

  return (
    <KeyboardAvoidingView
      behavior="padding"
      keyboardVerticalOffset={90}
      style={{ flex: 1, backgroundColor: C.bg }}
    >
      <Stack.Screen
        options={{
          title: "",
          headerRight: local
            ? () => (
                <Pressable
                  onPress={() => router.push(`/activity/${local.id}`)}
                  hitSlop={10}
                >
                  <Text style={{ color: C.neon, fontWeight: "800" }}>
                    Análise completa
                  </Text>
                </Pressable>
              )
            : mine
              ? undefined
              : () => (
                  <Pressable
                    hitSlop={12}
                    accessibilityLabel="Denunciar ou bloquear"
                    onPress={() =>
                      Alert.alert(a.athlete?.name ?? "Atleta", undefined, [
                        {
                          text: "Denunciar treino",
                          onPress: () =>
                            askReport(
                              { type: "activity", id: a.id, userId: a.user_id },
                              () => router.back(),
                            ),
                        },
                        {
                          text: "Bloquear atleta",
                          style: "destructive",
                          onPress: () =>
                            askBlock(
                              a.user_id,
                              a.athlete?.name ?? "este atleta",
                              () => router.back(),
                            ),
                        },
                        { text: "Cancelar", style: "cancel" },
                      ])
                    }
                  >
                    <Icon name="ellipsis.circle" size={22} color={C.white} />
                  </Pressable>
                ),
        }}
      />
      <ScrollView
        contentContainerStyle={{ paddingBottom: 30, gap: S.md }}
        keyboardShouldPersistTaps="handled"
      >
        {a.route?.length ? (
          <RouteMap
            segments={a.route}
            height={340}
            fullscreen={`/mapa/c-${a.id}`}
          />
        ) : null}
        <View style={{ paddingHorizontal: S.md, gap: S.md }}>
          <Pressable onPress={() => router.push(`/social/atleta/${a.user_id}`)}>
            <Row style={{ gap: S.sm }}>
              <Avatar athlete={a.athlete} />
              <View style={{ flex: 1 }}>
                <Text style={[F.h2, { color: C.white }]}>
                  {a.athlete?.name ?? "Atleta"}
                </Text>
                <Row style={{ gap: 4 }}>
                  <Icon name={typeIcon(a.type)} size={12} color={C.neon} />
                  <Text style={{ color: C.muted, fontSize: 13 }}>
                    {typeLabel(a.type)} · {fmtDate(a.start_ts)}
                  </Text>
                </Row>
              </View>
            </Row>
          </Pressable>
          <Text style={[F.title, { color: C.white, fontSize: 26 }]}>
            {a.title}
          </Text>
          {a.description ? (
            <Text style={[F.body, { color: C.white, opacity: 0.85 }]}>
              {a.description}
            </Text>
          ) : null}

          <Card style={{ gap: S.lg }}>
            <Row style={{ justifyContent: "space-between" }}>
              {a.distance > 0 ? (
                <Stat
                  label="Distância"
                  value={fmtKm(a.distance)}
                  unit="km"
                  size="big"
                  color={C.neon}
                />
              ) : null}
              {a.distance > 0 ? (
                paceType ? (
                  <Stat
                    label="Pace médio"
                    value={fmtPace(paceFrom(a.distance, a.moving_time))}
                    unit="/km"
                    size="big"
                  />
                ) : (
                  <Stat
                    label="Vel. média"
                    value={fmtSpeed(a.distance / Math.max(1, a.moving_time))}
                    unit="km/h"
                    size="big"
                  />
                )
              ) : (
                <Stat
                  label="Tempo"
                  value={fmtDuration(a.moving_time)}
                  size="big"
                  color={C.neon}
                />
              )}
            </Row>
            <Row style={{ justifyContent: "space-between" }}>
              <Stat label="Tempo" value={fmtDuration(a.moving_time)} />
              <Stat
                label="Elevação"
                value={String(Math.round(a.elev_gain))}
                unit="m"
              />
              {a.avg_hr ? (
                <Stat label="FC média" value={String(a.avg_hr)} unit="bpm" />
              ) : (
                <Stat
                  label="Calorias"
                  value={String(a.calories ?? 0)}
                  unit="kcal"
                />
              )}
            </Row>
            {a.sprint100 ? (
              <Row style={{ gap: 6 }}>
                <Icon name="bolt.fill" size={16} color={C.warn} />
                <Text style={{ color: C.white, fontWeight: "700" }}>
                  Caçada 100 m: ~{a.sprint100.toFixed(1)} s (tempo aproximado)
                </Text>
              </Row>
            ) : null}
          </Card>

          {paceType && splits.length > 1 ? (
            <Card style={{ gap: S.md }}>
              <Label>Pace por km</Label>
              <KmPaceBars splits={splits} formatPace={(p) => fmtPace(p)} />
            </Card>
          ) : null}

          <Row style={{ gap: S.sm }}>
            <HowlButton item={a} onChange={() => howls.reload()} />
            {howls.data?.length ? (
              <Text style={{ color: C.muted, flex: 1 }} numberOfLines={2}>
                {howls.data.map((h) => h.name.split(" ")[0]).join(", ")}
              </Text>
            ) : null}
          </Row>

          <Label>Comentários</Label>
          {comments.loading && !comments.data ? (
            <ActivityIndicator color={C.neon} />
          ) : null}
          {(comments.data ?? []).map((c) => (
            <Pressable
              key={c.id}
              onLongPress={() =>
                Alert.alert("Comentário", undefined, [
                  ...(c.user_id === me || mine
                    ? [
                        {
                          text: "Apagar",
                          style: "destructive" as const,
                          onPress: () =>
                            void deleteComment(c.id).then(comments.reload),
                        },
                      ]
                    : []),
                  ...(c.user_id !== me
                    ? [
                        {
                          text: "Denunciar comentário",
                          onPress: () =>
                            askReport(
                              { type: "comment", id: c.id, userId: c.user_id },
                              comments.reload,
                            ),
                        },
                        {
                          text: `Bloquear ${c.athlete?.name?.split(" ")[0] ?? "atleta"}`,
                          style: "destructive" as const,
                          onPress: () =>
                            askBlock(
                              c.user_id,
                              c.athlete?.name ?? "este atleta",
                              comments.reload,
                            ),
                        },
                      ]
                    : []),
                  { text: "Cancelar", style: "cancel" as const },
                ])
              }
              style={{ flexDirection: "row", gap: S.sm }}
            >
              <Avatar athlete={c.athlete} size={34} />
              <View
                style={{
                  flex: 1,
                  backgroundColor: C.card,
                  borderRadius: R.md,
                  padding: 12,
                  gap: 2,
                }}
              >
                <Row style={{ justifyContent: "space-between" }}>
                  <Text style={{ color: C.white, fontWeight: "800" }}>
                    {c.athlete?.name ?? "Atleta"}
                  </Text>
                  <Text style={{ color: C.muted, fontSize: 12 }}>
                    {ago(c.created_at)}
                  </Text>
                </Row>
                <Text style={{ color: C.white, fontSize: 15 }}>{c.body}</Text>
              </View>
            </Pressable>
          ))}
          {comments.data && !comments.data.length ? (
            <Text style={{ color: C.muted }}>Seja o primeiro a comentar.</Text>
          ) : null}
        </View>
      </ScrollView>
      <View
        style={{
          flexDirection: "row",
          gap: S.sm,
          padding: S.sm,
          paddingBottom: 28,
          borderTopWidth: 1,
          borderColor: C.graphite,
          backgroundColor: C.bg,
        }}
      >
        <TextInput
          value={text}
          onChangeText={setText}
          placeholder="Escreva um comentário…"
          placeholderTextColor={C.muted}
          multiline
          maxLength={500}
          style={{
            flex: 1,
            backgroundColor: C.card,
            color: C.white,
            borderRadius: 22,
            paddingHorizontal: 16,
            paddingTop: 12,
            paddingBottom: 12,
            fontSize: 16,
            maxHeight: 120,
          }}
        />
        <Pressable
          onPress={send}
          disabled={!text.trim() || sending}
          style={{
            width: 46,
            height: 46,
            borderRadius: 23,
            backgroundColor: text.trim() ? C.neon : C.graphite,
            alignItems: "center",
            justifyContent: "center",
            alignSelf: "flex-end",
          }}
        >
          {sending ? (
            <ActivityIndicator color={C.bg} />
          ) : (
            <Icon
              name="arrow.up"
              size={20}
              color={text.trim() ? C.bg : C.muted}
            />
          )}
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}
