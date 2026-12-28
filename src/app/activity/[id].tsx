import { Image } from 'expo-image';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { ActionSheetIOS, ActivityIndicator, Alert, Pressable, ScrollView, View } from 'react-native';

import { Text } from '@/components/Text';
import { AreaChart, GradePaceChart, KmPaceBars, SplitBars, ZoneBars } from '@/components/charts';
import { RouteMap } from '@/components/RouteMap';
import { TipoCard } from '@/components/tipo';
import { Button, Card, Icon, Label, Row, Stat } from '@/components/ui';
import {
  activityEfforts,
  deleteActivity,
  effectiveMaxHr,
  getActivity,
  getGuided,
  getHeartRate,
  getProfile,
  getTrack,
  listGear,
  personalRecords,
} from '@/lib/db';
import { shareGpx } from '@/lib/files';
import {
  chartSeries,
  fmtDuration,
  fmtKm,
  fmtPace,
  fmtSpeed,
  gapPace,
  gradeSeries,
  HR_ZONES,
  hrZoneTimes,
  PACE_ZONES,
  paceFrom,
  paceZoneTimes,
  splits,
  thresholdPace,
} from '@/lib/geo';
import { connectHealth, syncActivityHeartRate } from '@/lib/health';
import { deleteCloudActivity, segmentMatchesFor, syncActivity, useAsync } from '@/lib/social';
import { sprint100 } from '@/lib/social-geo';
import { VISIBILITY, type Visibility } from '@/lib/types';
import { GOLD } from '@/components/ShareCards';
import { hyroxCalories, hyroxSplit } from '@/lib/hyrox';
import { CrossResult } from '@/components/cross';
import { crossDaAtividade } from '@/lib/cross';
import { fmtKg, registroDaAtividade, type Registro } from '@/lib/academia';
import { paceSemAquecimento } from '@/lib/warmup';
import type { GuidedResult } from '@/lib/guided';
import { C, F, R, S } from '@/lib/theme';
import { isPaceType, typeIcon, typeLabel } from '@/lib/types';
import { fmtDate, useData } from '@/lib/useData';

export default function ActivityDetail() {
  const { id: idParam } = useLocalSearchParams<{ id: string }>();
  const id = Number(idParam);
  const a = useData(() => getActivity(id), [id]);
  const track = useMemo(() => getTrack(id), [id]);
  const hr = useData(() => getHeartRate(id), [id]);
  const efforts = useData(() => activityEfforts(id), [id]);
  const gear = useData(listGear).find((g) => g.id === a?.gear_id);
  const profile = useData(getProfile);
  const guided = useMemo(() => getGuided(id), [id]);
  const gym = useMemo(() => registroDaAtividade(id), [id]);
  const cross = useMemo(() => crossDaAtividade(id), [id]);
  const [loadingHr, setLoadingHr] = useState(false);

  const sprint = useMemo(() => (a ? sprint100(track, a.type) : null), [track, a]);
  const segLatLon = useMemo(() => {
    const m = new Map<number, [number, number][]>();
    track.forEach((p) => {
      if (!m.has(p[5])) m.set(p[5], []);
      m.get(p[5])!.push([p[1], p[2]]);
    });
    return [...m.values()].filter((x) => x.length > 1);
  }, [track]);
  const sp = useMemo(() => (a ? splits(track, a.type) : []), [track, a]);
  const series = useMemo(() => (a ? chartSeries(track, a.type) : { pace: [], speed: [], elev: [] }), [track, a]);
  const grades = useMemo(() => (a && a.type !== 'ride' ? gradeSeries(track, a.type) : []), [track, a]);
  const gap = useMemo(() => (a && a.type !== 'ride' ? gapPace(track, a.type) : null), [track, a]);
  const prs = useData(() => personalRecords('run'));
  const threshold = useMemo(() => thresholdPace(prs), [prs]);
  const zoneTimes = useMemo(
    () => (a && threshold && (a.type === 'run' || a.type === 'hike' || a.type === 'walk') ? paceZoneTimes(track, a.type, threshold) : null),
    [track, a, threshold],
  );

  if (!a) {
    return (
      <View style={{ flex: 1, backgroundColor: C.bg, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ color: C.muted }}>Atividade não encontrada.</Text>
      </View>
    );
  }

  const paceType = isPaceType(a.type);
  const semAquec = paceType ? paceSemAquecimento(guided) : null;
  const maxHr = effectiveMaxHr(profile);
  const zones = hr.length > 1 ? hrZoneTimes(hr, maxHr) : null;
  const zoneTotal = zones ? zones.reduce((s, z) => s + z, 0) : 0;

  const fetchHr = async () => {
    setLoadingHr(true);
    try {
      if (!profile.healthConnected) {
        const ok = await connectHealth();
        if (!ok) {
          Alert.alert(
            'App Saúde indisponível',
            'Não foi possível acessar o app Saúde. Confira em Ajustes > Saúde > Acesso a Dados > FLOWRITMO se a leitura de batimentos está liberada.',
          );
          return;
        }
      }
      const n = await syncActivityHeartRate(a.id, a.start_ts, a.end_ts);
      if (!n) {
        Alert.alert(
          'Nenhum batimento encontrado',
          'Abra o app Haylou Fun e deixe o relógio sincronizar. Quando você voltar ao FLOWRITMO, os batimentos entram sozinhos neste treino.',
        );
      }
    } finally {
      setLoadingHr(false);
    }
  };

  const menu = () =>
    ActionSheetIOS.showActionSheetWithOptions(
      { options: ['Cancelar', 'Editar', 'Exportar GPX', 'Excluir'], cancelButtonIndex: 0, destructiveButtonIndex: 3, userInterfaceStyle: 'dark' },
      (i) => {
        if (i === 1) router.push(`/edit/${a.id}`);
        if (i === 2) void shareGpx(a.id);
        if (i === 3)
          Alert.alert('Excluir atividade?', 'Isso não pode ser desfeito.', [
            { text: 'Cancelar', style: 'cancel' },
            {
              text: 'Excluir',
              style: 'destructive',
              onPress: () => {
                void deleteCloudActivity(a.cloud_id).catch(() => null);
                deleteActivity(a.id);
                router.back();
              },
            },
          ]);
      },
    );

  return (
    <>
      <Stack.Screen
        options={{
          headerRight: () => (
            <Row style={{ gap: 18 }}>
              <Pressable onPress={() => router.push(`/share/${a.id}`)} hitSlop={10}>
                <Icon name="square.and.arrow.up" size={22} color={C.neon} />
              </Pressable>
              <Pressable onPress={menu} hitSlop={10}>
                <Icon name="ellipsis.circle" size={22} color={C.neon} />
              </Pressable>
            </Row>
          ),
        }}
      />
      <ScrollView style={{ flex: 1, backgroundColor: C.bg }} contentContainerStyle={{ paddingBottom: 60, gap: S.md }}>
        {segLatLon.length ? <RouteMap segments={segLatLon} height={360} fullscreen={`/mapa/${a.id}`} /> : null}

        <View style={{ paddingHorizontal: S.md, gap: S.md }}>
          <View style={{ gap: 4 }}>
            <Row style={{ gap: 6 }}>
              <Icon name={typeIcon(a.type)} size={16} color={C.neon} />
              <Text style={{ color: C.muted, fontWeight: '700' }}>
                {typeLabel(a.type)} · {fmtDate(a.start_ts)}
              </Text>
            </Row>
            <Text style={[F.title, { color: C.white, fontSize: 26 }]}>{a.title}</Text>
            {a.description ? <Text style={[F.body, { color: C.white, opacity: 0.85 }]}>{a.description}</Text> : null}
          </View>

          <TipoCard a={a} chave={hr.length} />

          <MatilhaCard localId={a.id} cloudId={a.cloud_id} visibility={a.visibility} hasTrack={track.length > 1} sprint={sprint} />

          <Card style={{ gap: S.lg }}>
            <Row style={{ justifyContent: 'space-between' }}>
              {a.distance > 0 ? <Stat label="Distância" value={fmtKm(a.distance)} unit="km" size="big" color={C.neon} /> : null}
              {a.distance > 0 ? (
                paceType ? (
                  <Stat label="Pace médio" value={fmtPace(paceFrom(a.distance, a.moving_time))} unit="/km" size="big" />
                ) : (
                  <Stat label="Vel. média" value={fmtSpeed(a.distance / Math.max(1, a.moving_time))} unit="km/h" size="big" />
                )
              ) : (
                <Stat label="Tempo" value={fmtDuration(a.moving_time)} size="big" color={C.neon} />
              )}
            </Row>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: S.lg }}>
              {[
                a.distance > 0 && ['Tempo em mov.', fmtDuration(a.moving_time), ''],
                ['Tempo total', fmtDuration(a.elapsed_time), ''],
                a.distance > 0 && (a.elev_gain > 0 || track.some((p) => p[3] != null)) && ['Elevação', String(Math.round(a.elev_gain)), 'm'],
                ['Calorias', String(Math.round(a.calories)), 'kcal'],
                a.max_speed > 0 && paceType && ['Pace máx.', fmtPace(1000 / a.max_speed), '/km'],
                a.max_speed > 0 && ['Vel. máx.', fmtSpeed(a.max_speed), 'km/h'],
                semAquec && ['Sem aquec.', fmtPace(semAquec), '/km'],
                a.avg_hr && ['FC média', String(a.avg_hr), 'bpm'],
                a.max_hr && ['FC máx.', String(a.max_hr), 'bpm'],
                a.effort && ['Esforço', `${a.effort}/10`, ''],
              ]
                .filter((x): x is [string, string, string] => !!x)
                .map(([l, v, u]) => (
                  <View key={l} style={{ width: '33.3%' }}>
                    <Stat label={l} value={v} unit={u || undefined} />
                  </View>
                ))}
            </View>
            {gear ? (
              <Row style={{ gap: 8 }}>
                <Icon name={gear.kind === 'bike' ? 'bicycle' : 'shoeprints.fill'} size={16} color={C.muted} />
                <Text style={{ color: C.muted, fontWeight: '700' }}>
                  {gear.name} · {Math.round(gear.used_km)} km
                </Text>
              </Row>
            ) : null}
          </Card>

          {guided?.laps.some((l) => l.kind === 'station') ? <HyroxResult g={guided} weight={profile.weight} /> : null}
          {gym?.items.length ? <GymResult r={gym} /> : null}
          {cross?.partes.length ? <CrossResult r={cross} /> : null}

          {a.photo_uri ? <Image source={{ uri: a.photo_uri }} style={{ width: '100%', height: 300, borderRadius: R.md }} contentFit="cover" /> : null}

          {efforts.some((e) => e.rank === 1) ? (
            <Pressable
              onPress={() => router.push(`/share/${a.id}?tpl=pr`)}
              accessibilityLabel="Compartilhar recorde pessoal"
              style={{ flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: 'rgba(242,193,78,0.12)', borderWidth: 1.5, borderColor: GOLD, borderRadius: R.md, padding: 12 }}>
              <Image source={require('../../../assets/images/wolf-gold.png')} style={{ width: 40, height: 38 }} contentFit="contain" />
              <View style={{ flex: 1 }}>
                <Text style={{ color: GOLD, fontWeight: '900', fontSize: 15 }}>Novo recorde pessoal!</Text>
                <Text style={{ color: C.white, fontWeight: '700', fontSize: 13 }}>
                  {efforts
                    .filter((e) => e.rank === 1)
                    .map((e) => e.label)
                    .join(' · ')}{' '}
                  · toque para compartilhar
                </Text>
              </View>
              <Icon name="square.and.arrow.up" size={18} color={GOLD} />
            </Pressable>
          ) : null}

          <Button title="Compartilhar (story, parciais, marcas…)" icon="camera.fill" onPress={() => router.push(`/share/${a.id}`)} />

          {/* Frequência cardíaca */}
          <Card style={{ gap: S.md }}>
            <Row style={{ justifyContent: 'space-between' }}>
              <Row style={{ gap: 8 }}>
                <Icon name="heart.fill" size={18} color={C.hr} />
                <Text style={[F.h2, { color: C.white }]}>Frequência cardíaca</Text>
              </Row>
              {hr.length ? (
                <Pressable onPress={fetchHr} hitSlop={10}>
                  {loadingHr ? <ActivityIndicator color={C.neon} /> : <Icon name="arrow.clockwise" size={18} color={C.neon} />}
                </Pressable>
              ) : null}
            </Row>
            {hr.length > 1 ? (
              <>
                <AreaChart
                  data={hr.map(([t, b]) => ({ x: (t - a.start_ts) / 60000, y: b }))}
                  color={C.hr}
                  formatY={(y) => `${Math.round(y)} bpm`}
                  formatX={(x) => `${Math.round(x)} min`}
                />
                {zones ? (
                  <View style={{ gap: 6 }}>
                    <Label>Zonas (FC máx. {maxHr})</Label>
                    {HR_ZONES.map((z, i) => (
                      <Row key={z.name} style={{ gap: 8 }}>
                        <Text style={{ width: 110, color: C.muted, fontWeight: '700', fontSize: 12 }}>{z.name}</Text>
                        <View style={{ flex: 1, height: 14, backgroundColor: C.graphite, borderRadius: 4, overflow: 'hidden' }}>
                          <View
                            style={{
                              width: `${zoneTotal ? (zones[i] / zoneTotal) * 100 : 0}%`,
                              height: '100%',
                              backgroundColor: ['#4A90E2', C.neon, '#FFD60A', C.warn, C.hr][i],
                            }}
                          />
                        </View>
                        <Text style={{ width: 52, textAlign: 'right', color: C.white, fontWeight: '700', fontSize: 12 }}>{fmtDuration(zones[i])}</Text>
                      </Row>
                    ))}
                  </View>
                ) : null}
              </>
            ) : (
              <View style={{ gap: S.sm }}>
                <Text style={{ color: C.muted }}>
                  Puxe os batimentos do seu relógio (Haylou → app Saúde). Sincronize o Haylou Fun antes.
                </Text>
                <Button title={loadingHr ? 'Buscando…' : 'Buscar FC do relógio'} variant="secondary" icon="applewatch" onPress={fetchHr} disabled={loadingHr} />
              </View>
            )}
          </Card>

          {sp.length > 1 ? (
            <Card style={{ gap: S.md }}>
              <Text style={[F.h2, { color: C.white }]}>Parciais</Text>
              <SplitBars
                items={sp.map((s) => ({
                  label: Number.isInteger(s.km) ? String(s.km) : s.km.toFixed(1).replace('.', ','),
                  value: s.time / (s.distance / 1000),
                  text: paceType ? `${fmtPace(s.time / (s.distance / 1000))} /km` : `${fmtSpeed(s.distance / s.time)} km/h`,
                  sub: `${s.elev >= 0 ? '+' : ''}${Math.round(s.elev)} m`,
                }))}
              />
            </Card>
          ) : null}

          {paceType && sp.filter((x) => x.distance >= 999).length > 1 ? (
            <Card style={{ gap: S.md }}>
              <Row style={{ justifyContent: 'space-between' }}>
                <Text style={[F.h2, { color: C.white }]}>Pace por km</Text>
                {(() => {
                  const full = sp.filter((x) => x.distance >= 999);
                  const best = full.reduce((m, x) => (x.time < m.time ? x : m), full[0]);
                  return (
                    <Text style={{ color: C.neon, fontWeight: '800' }}>
                      Mais rápida: km {best.km} · {fmtPace(best.time)}
                    </Text>
                  );
                })()}
              </Row>
              <KmPaceBars splits={sp.filter((x) => x.distance >= 999).map((x) => ({ km: x.km, pace: x.time }))} formatPace={fmtPace} />
            </Card>
          ) : null}

          {grades.length > 4 ? (
            <Card style={{ gap: S.md }}>
              <Row style={{ justifyContent: 'space-between' }}>
                <Text style={[F.h2, { color: C.white }]}>Inclinação × Pace</Text>
                {gap ? (
                  <View style={{ alignItems: 'flex-end' }}>
                    <Text style={{ color: C.muted, fontSize: 11, fontWeight: '700' }}>PACE AJUSTADO (GAP)</Text>
                    <Text style={{ color: C.neon, fontWeight: '900', fontSize: 18 }}>{fmtPace(gap)} /km</Text>
                  </View>
                ) : null}
              </Row>
              <GradePaceChart data={grades} formatPace={(x) => `${fmtPace(x)} /km`} />
              <Text style={{ color: C.muted, fontSize: 12, lineHeight: 17 }}>
                O pace ajustado mostra quanto você correria no plano com o mesmo esforço: subida conta a favor, descida conta contra.
              </Text>
            </Card>
          ) : null}

          {zoneTimes && zoneTimes.some((z) => z > 0) && threshold ? (
            <Card style={{ gap: S.md }}>
              <Row style={{ justifyContent: 'space-between' }}>
                <Text style={[F.h2, { color: C.white }]}>Zonas Lobo</Text>
                <Text style={{ color: C.muted, fontSize: 12, fontWeight: '700' }}>limiar {fmtPace(threshold)} /km</Text>
              </Row>
              <ZoneBars
                zones={PACE_ZONES.map((z, i) => ({ name: z.name, hint: z.hint, color: z.color, seconds: zoneTimes[i], text: fmtDuration(zoneTimes[i]) }))}
              />
            </Card>
          ) : null}

          {efforts.length ? (
            <Card style={{ gap: S.sm }}>
              <Text style={[F.h2, { color: C.white }]}>Melhores esforços</Text>
              {efforts.map((e) => (
                <Row key={e.label} style={{ justifyContent: 'space-between', paddingVertical: 6 }}>
                  <Row style={{ gap: 8 }}>
                    {e.rank <= 3 ? (
                      <View style={{ backgroundColor: e.rank === 1 ? C.neon : C.graphite, borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2 }}>
                        <Text style={{ color: e.rank === 1 ? C.bg : C.white, fontWeight: '900', fontSize: 11 }}>
                          {e.rank === 1 ? 'RECORDE' : `${e.rank}º MELHOR`}
                        </Text>
                      </View>
                    ) : null}
                    <Text style={{ color: C.white, fontWeight: '700' }}>{e.label}</Text>
                  </Row>
                  <Text style={[F.h2, { color: C.white, fontVariant: ['tabular-nums'] }]}>{fmtDuration(e.time)}</Text>
                </Row>
              ))}
            </Card>
          ) : null}

          {paceType && series.pace.length > 5 ? (
            <Card>
              <Text style={[F.h2, { color: C.white }]}>Pace</Text>
              <AreaChart data={series.pace} invert formatY={(y) => `${fmtPace(y)} /km`} />
            </Card>
          ) : null}
          {!paceType && series.speed.length > 5 ? (
            <Card>
              <Text style={[F.h2, { color: C.white }]}>Velocidade</Text>
              <AreaChart data={series.speed} formatY={(y) => `${y.toFixed(1).replace('.', ',')} km/h`} />
            </Card>
          ) : null}
          {series.elev.length > 5 ? (
            <Card>
              <Text style={[F.h2, { color: C.white }]}>Elevação</Text>
              <AreaChart data={series.elev} color="#9AA0A6" formatY={(y) => `${Math.round(y)} m`} />
            </Card>
          ) : null}
        </View>
      </ScrollView>
    </>
  );
}

function MatilhaCard({ localId, cloudId, visibility, hasTrack, sprint }: { localId: number; cloudId: string | null; visibility: Visibility | null; hasTrack: boolean; sprint: number | null }) {
  const matches = useAsync(() => (hasTrack ? segmentMatchesFor(localId) : Promise.resolve([])), [localId, hasTrack]);
  const [sending, setSending] = useState(false);
  const vis = VISIBILITY.find((v) => v.key === (visibility ?? getProfile().defaultVisibility))!;
  return (
    <Card style={{ gap: S.md }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Label color={C.neon}>Matilha</Label>
        <Row style={{ gap: 6 }}>
          <Icon name={vis.icon} size={14} color={C.muted} />
          <Text style={{ color: C.muted, fontWeight: '700' }}>{vis.label}</Text>
        </Row>
      </Row>
      {cloudId ? (
        <Button title="Uivos e comentários" icon="bubble.left.and.bubble.right.fill" variant="secondary" onPress={() => router.push(`/social/treino/${cloudId}`)} />
      ) : (
        <Button
          title={sending ? 'Enviando…' : 'Publicar na Matilha'}
          icon="paperplane.fill"
          variant="secondary"
          disabled={sending}
          onPress={async () => {
            setSending(true);
            try {
              await syncActivity(localId);
              matches.reload();
            } catch (e) {
              Alert.alert('Sem conexão', (e as Error).message);
            } finally {
              setSending(false);
            }
          }}
        />
      )}
      {sprint ? (
        <Row style={{ gap: 6 }}>
          <Icon name="bolt.fill" size={16} color={C.warn} />
          <Text style={{ color: C.white, fontWeight: '700', flex: 1 }}>Caçada 100 m: ~{sprint.toFixed(1)} s (aproximado, trecho plano)</Text>
        </Row>
      ) : null}
      {(matches.data ?? []).map((m) => (
        <Pressable key={m.segment.id} onPress={() => router.push(`/social/territorio/${m.segment.id}`)}>
          <Row style={{ gap: 8 }}>
            <Icon name={m.result.valid ? 'crown.fill' : 'xmark.octagon.fill'} size={16} color={m.result.valid ? C.warn : C.danger} />
            <Text style={{ color: C.white, fontWeight: '700', flex: 1 }} numberOfLines={1}>
              {m.segment.name}
            </Text>
            <Text style={{ color: m.result.valid ? C.neon : C.muted, fontWeight: '700' }}>{m.result.valid ? fmtDuration(m.result.time) : m.result.reason}</Text>
          </Row>
        </Pressable>
      ))}
      {hasTrack ? (
        <Button title="Criar trajeto do Território com este treino" icon="crown" variant="ghost" onPress={() => router.push(`/social/territorio/novo?from=${localId}`)} />
      ) : null}
    </Card>
  );
}

/** Academia: exercícios, séries e cargas do treino. */
function GymResult({ r }: { r: Registro }) {
  const vol = r.items.reduce((t, it) => t + it.series.reduce((v, x) => v + (x.kg ? x.kg * x.reps : 0), 0), 0);
  const series = r.items.reduce((t, it) => t + it.series.length, 0);
  return (
    <Card style={{ gap: S.sm }}>
      <Label color={C.neon}>{r.fichaName} · exercícios</Label>
      <Row style={{ gap: S.lg }}>
        <Stat label="Exercícios" value={String(r.items.length)} />
        <Stat label="Séries" value={String(series)} />
        {vol ? <Stat label="Volume" value={vol >= 1000 ? `${fmtKg(Math.round(vol / 100) / 10)} t` : `${Math.round(vol)} kg`} /> : null}
      </Row>
      {r.items.map((it, i) => (
        <View key={i} style={{ paddingVertical: 6, borderTopWidth: 1, borderTopColor: C.graphite, gap: 2 }}>
          <Text style={{ color: C.white, fontWeight: '800' }}>{it.name}</Text>
          <Text style={{ color: C.muted, fontWeight: '600' }}>{it.series.map((x) => `${x.reps}${x.kg ? ` × ${fmtKg(x.kg)} kg` : ''}`).join('  ·  ')}</Text>
        </View>
      ))}
    </Card>
  );
}

/** HYROX: tempo e calorias (estimadas) de cada corrida e estação. */
function HyroxResult({ g, weight }: { g: GuidedResult; weight: number }) {
  const kc = hyroxCalories(g.laps, weight);
  const sp = hyroxSplit(g.laps);
  return (
    <Card style={{ gap: S.sm, borderWidth: 1, borderColor: GOLD }}>
      <Label color={GOLD}>HYROX · trechos</Label>
      <Row style={{ gap: S.lg }}>
        <Stat label="Corrida" value={fmtDuration(sp.run)} />
        <Stat label="Estações" value={fmtDuration(sp.stations)} />
        <Stat label="Calorias" value={`~${Math.round(kc.total)}`} unit="kcal" color={GOLD} />
      </Row>
      {kc.trechos.map((t, i) => (
        <Row key={i} style={{ justifyContent: 'space-between', paddingVertical: 6, borderTopWidth: 1, borderTopColor: C.graphite }}>
          <Text style={{ color: t.kind === 'station' ? GOLD : C.white, fontWeight: '800', flex: 1 }} numberOfLines={1}>
            {t.label}
          </Text>
          <Text style={{ color: C.white, fontWeight: '800', width: 70, textAlign: 'right', fontVariant: ['tabular-nums'] }}>{fmtDuration(t.time)}</Text>
          <Text style={{ color: C.muted, fontWeight: '700', width: 80, textAlign: 'right' }}>~{Math.round(t.kcal)} kcal</Text>
        </Row>
      ))}
      <Text style={{ color: C.gray, fontSize: 12 }}>
        Calorias aproximadas: corrida pela distância e pelo seu peso; estações pelo gasto médio de cada exercício (MET) × peso × tempo. O tempo de cada estação inclui a
        transição (Roxzone).
      </Text>
    </Card>
  );
}
