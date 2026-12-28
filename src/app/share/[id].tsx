// Gerador de imagens para Instagram (story 9:16 ou feed 4:5), no estilo dos cards do Strava.
import * as ImagePicker from 'expo-image-picker';
import * as MediaLibrary from 'expo-media-library';
import { useLocalSearchParams } from 'expo-router';
import * as Sharing from 'expo-sharing';
import { useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { captureRef } from 'react-native-view-shot';
import { ActivityIndicator, Alert, ScrollView, type View as RNView } from 'react-native';
import { Defs, LinearGradient as SvgLinearGradient, Rect, Stop } from 'react-native-svg';

// fora da arte a escala é 1: estes View/Text valem para a tela inteira
import { Arte, gerarImagem, Image, Svg, Text, View } from '@/components/arte';
import { CLEAN, CleanCard, type CleanKind, type Stat } from '@/components/CleanCards';
import { NeonRoute } from '@/components/NeonRoute';
import {
  Brand,
  ChaoCard,
  Checker,
  EffortsCard,
  GiganteCard,
  Halo,
  PeitoCard,
  PRCard,
  SoLobo,
  SplitsBlock,
  SplitsCard,
  TrajetoCard,
  WorkoutCard,
  type HaloLevel,
  type ShareNumbers,
} from '@/components/ShareCards';
import { Button, Chip, Label, Row } from '@/components/ui';
import { activityEfforts, getActivity, getGuided, getTrack, kvGet, kvSet } from '@/lib/db';
import { listWorkouts } from '@/lib/workouts';
import { bestEfforts, elevationGain, fmtDuration, fmtKm, fmtPace, fmtSpeed, paceFrom, previewCoords, sliceTrack, splits, trackTotals } from '@/lib/geo';
import { C, S } from '@/lib/theme';
import { isPaceType, typeLabel } from '@/lib/types';
import { fmtDateShort } from '@/lib/useData';

type Template = CleanKind | 'chao' | 'trajeto' | 'gigante' | 'peito' | 'sticker' | 'combo' | 'dark' | 'photo' | 'splits' | 'pr' | 'marcas' | 'treino';
type Trecho = 'all' | 'main' | 'custom';
type Format = 'story' | 'feed';

const W = 300; // largura da prévia; a exportação sai em 1080 px
const DIAS = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

export default function Share() {
  const params = useLocalSearchParams<{ id: string; tpl?: string; robo?: string; fmt?: string; lobo?: string; nome?: string }>();
  const id = Number(params.id);
  const a = getActivity(id);
  const track = useMemo(() => getTrack(id), [id]);
  const guided = useMemo(() => getGuided(id), [id]);
  const prs = useMemo(() => activityEfforts(id).filter((e) => e.rank === 1), [id]);
  const fullCoords = useMemo(() => previewCoords(track, 600), [track]);
  const [tpl, setTpl] = useState<Template>(() => params.robo ? (params.tpl as Template) :
    params.tpl === 'pr' && prs.length ? 'pr' : prs.length ? 'pr' : 'chao',
  );
  const [format, setFormat] = useState<Format>((params.fmt as Format) ?? 'story');
  const [clear, setClear] = useState(true); // fundo transparente (PNG recortado) nos cards de texto
  const [soLobo, setSoLobo] = useState(() => params.lobo === '1');
  const [halo, setHalo] = useState<HaloLevel>(0.35); // sombra esfumada atrás do PNG (fotos claras)
  const saved = useMemo(() => listWorkouts(), []);
  const [wid, setWid] = useState<string | null>(null); // treino escolhido quando a corrida não foi guiada
  const [photo, setPhoto] = useState<string | null>(a?.photo_uri ?? null);
  const [busy, setBusy] = useState(false);
  const [prIdx, setPrIdx] = useState(Math.max(0, prs.length - 1)); // por padrão, o PR de maior distância
  const [splitBy, setSplitBy] = useState<'km' | 'etapa'>(guided?.laps.length ? 'etapa' : 'km');
  const ref = useRef<ComponentRef<typeof RNView>>(null);

  // ---- trecho: treino todo, sem aquecimento/desaquecimento, ou escolhido
  const total = useMemo(() => (track.length > 1 && a ? trackTotals(track, a.type).distance : 0), [track, a]);
  const ends = useMemo(() => {
    const laps = guided?.laps ?? [];
    let i = 0;
    while (i < laps.length && laps[i].kind === 'warmup') i++;
    let j = laps.length - 1;
    while (j >= i && laps[j].kind === 'cooldown') j--;
    if (!laps.length || (i === 0 && j === laps.length - 1) || j < i) return null;
    return { from: i > 0 ? laps[i - 1].endDist : 0, to: j < laps.length - 1 ? laps[j + 1].startDist : total };
  }, [guided, total]);
  const [trecho, setTrecho] = useState<Trecho>('all');
  const [from, setFrom] = useState(0);
  const [to, setTo] = useState(0);
  const range = useMemo(() => (trecho === 'main' && ends ? ends : trecho === 'custom' ? { from, to } : null), [trecho, ends, from, to]);
  const startCustom = () => {
    const base = ends ?? { from: 0, to: total };
    setFrom(Math.round(base.from / 100) * 100);
    setTo(Math.round(base.to / 100) * 100);
    setTrecho('custom');
  };

  const part = useMemo(() => (range && a ? sliceTrack(track, a.type, range.from, range.to) : track), [range, track, a]);
  const coords = useMemo(() => (range ? previewCoords(part, 600) : fullCoords), [range, part, fullCoords]);

  useEffect(() => {
    if (!params.robo) return;
    const t = setTimeout(async () => {
      try {
        const b64 = await captureRef(ref, { format: 'png', quality: 0.95, result: 'base64' });
        await fetch('http://127.0.0.1:8099/' + params.nome, { method: 'POST', body: b64 });
      } catch (e) { console.log('[demo] export ' + String(e)); }
    }, 4000);
    return () => clearTimeout(t);
  }, []); // eslint-disable-line
  if (!a) return null;
  const H = format === 'story' ? (W * 16) / 9 : (W * 5) / 4;
  const paceType = isPaceType(a.type);
  const pt = range ? trackTotals(part, a.type) : { distance: a.distance, time: a.moving_time };
  const dist = pt.distance;
  const time = pt.time;
  const hasDist = dist > 0;
  const stats: [string, string][] = [
    ...(hasDist ? ([['Distância', `${fmtKm(dist)} km`]] as [string, string][]) : []),
    ...(hasDist
      ? ([[paceType ? 'Pace' : 'Velocidade', paceType ? `${fmtPace(paceFrom(dist, time))} /km` : `${fmtSpeed(dist / Math.max(1, time))} km/h`]] as [string, string][])
      : []),
    ['Tempo', fmtDuration(time)],
    ...(!hasDist && a.avg_hr ? ([['FC média', `${a.avg_hr} bpm`]] as [string, string][]) : []),
    ...(!hasDist ? ([['Calorias', `${Math.round(a.calories)} kcal`]] as [string, string][]) : []),
  ];
  const sp = splits(part, a.type).filter((x) => x.distance >= 999);

  // parciais por etapa do treino guiado (dentro do trecho escolhido)
  const lapRows = (guided?.laps ?? [])
    .filter((l) => !range || (l.startDist >= range.from - 5 && l.endDist <= range.to + 5))
    .map((l, i) => {
      const km = (l.endDist - l.startDist) / 1000;
      const secs = km > 0.02 ? l.time / km : 0;
      return { key: String(i), label: l.label.replace(/^(\w)\w+ (\d+) de \d+$/, '$1$2').slice(0, 4), value: secs ? fmtPace(secs) : '--', secs, color: l.kind === 'work' ? C.neon : C.graphite };
    })
    .filter((r) => r.secs > 0);
  const kmRows = sp.map((x) => ({ key: String(x.km), label: String(x.km), value: paceType ? fmtPace(x.time) : fmtSpeed(1000 / x.time), secs: x.time }));

  // melhores marcas deste treino (no trecho escolhido); lobo dourado quando é PR
  const prTime = new Map(prs.map((e) => [e.label, e.time]));
  const marcas = (range ? bestEfforts(part, a.type) : activityEfforts(id)).map((e) => ({
    ...e,
    pr: prTime.has(e.label) && Math.abs((prTime.get(e.label) ?? 0) - e.time) < 1,
  }));
  const pr = prs[Math.min(prIdx, prs.length - 1)];
  const n: ShareNumbers = {
    kind: typeLabel(a.type),
    time: fmtDuration(time),
    dist: hasDist ? fmtKm(dist) : null,
    pace: hasDist ? (paceType ? `${fmtPace(paceFrom(dist, time))} /km` : `${fmtSpeed(dist / Math.max(1, time))} km/h`) : null,
    paceLabel: paceType ? 'Pace' : 'Km/h',
    paceShort: hasDist ? (paceType ? fmtPace(paceFrom(dist, time)) : fmtSpeed(dist / Math.max(1, time))) : null,
    hr: a.avg_hr ? `${Math.round(a.avg_hr)} BPM` : null,
    kcal: a.calories > 0 ? `${Math.round(a.calories)} KCAL` : null,
  };
  const story = format === 'story';
  const limpo = CLEAN.find((m) => m.key === tpl);
  const transparent = !!limpo || tpl === 'chao' || tpl === 'trajeto' || tpl === 'gigante' || tpl === 'peito' || tpl === 'sticker' || tpl === 'combo' || (clear && (tpl === 'splits' || tpl === 'pr' || tpl === 'marcas' || tpl === 'treino'));
  const hl = transparent ? halo : 0;
  const plan = guided ? null : saved.find((w) => w.id === wid) || saved[0] || null;
  const splitRows = splitBy === 'etapa' && lapRows.length ? lapRows : kmRows;

  // números dos modelos limpos: os 3 principais e, se houver, mais 3
  const alts = part.map((x) => x[3]).filter((x): x is number => x != null && Number.isFinite(x));
  const seis: Stat[] = [
    ...(stats.slice(0, hasDist ? 3 : 1) as Stat[]),
    ...(hasDist && alts.length > 2 ? ([['Elevação', `${Math.round(range ? elevationGain(part) : a.elev_gain)} m`]] as Stat[]) : []),
    ...(!range && a.calories > 0 ? ([['Calorias', `${Math.round(a.calories)} kcal`]] as Stat[]) : []),
    ...(!range && a.avg_hr ? ([['FC média', `${Math.round(a.avg_hr)} bpm`]] as Stat[]) : []),
    ...(!range && !hasDist && a.max_hr ? ([['FC máxima', `${Math.round(a.max_hr)} bpm`]] as Stat[]) : []),
    ...(hasDist && alts.length > 2 ? ([['Alt. máx.', `${Math.round(alts.reduce((m, x) => Math.max(m, x), -Infinity))} m`]] as Stat[]) : []),
  ].slice(0, 6) as Stat[];
  const quando = new Date(a.start_ts);

  const capture = () => gerarImagem(ref, transparent);

  const onShare = async () => {
    setBusy(true);
    try {
      const uri = await capture();
      await Sharing.shareAsync(uri, { mimeType: transparent ? 'image/png' : 'image/jpeg', UTI: transparent ? 'public.png' : 'public.jpeg' });
    } catch (e) {
      Alert.alert('Erro', e instanceof Error ? e.message : 'Não foi possível gerar a imagem.');
    } finally {
      setBusy(false);
    }
  };

  const onSave = async () => {
    setBusy(true);
    try {
      const perm = await MediaLibrary.requestPermissionsAsync(true);
      if (!perm.granted) {
        Alert.alert('Sem acesso às fotos', 'Libere em Ajustes > FLOWRITMO > Fotos.');
        return;
      }
      const uri = await capture();
      await MediaLibrary.Asset.create(uri);
      Alert.alert(
        'Salvo na galeria!',
        transparent
          ? 'No Instagram, abra o story com uma foto sua e toque no ícone de figurinha > foto da galeria para colar por cima.'
          : 'Agora é só postar no Instagram.',
      );
    } catch (e) {
      Alert.alert('Erro', e instanceof Error ? e.message : 'Não foi possível salvar.');
    } finally {
      setBusy(false);
    }
  };

  const pickPhoto = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1 });
    if (!res.canceled && res.assets?.[0]) {
      setPhoto(res.assets[0].uri);
      setTpl('photo');
    }
  };

  const routeH = format === 'story' ? 220 : 150;

  const canvas = (() => {
    if (limpo) {
      return (
        <CleanCard
          kind={limpo.key}
          stats={seis}
          coords={coords}
          story={story}
          soLobo={soLobo}
          dia={DIAS[quando.getDay()]}
          data={`${quando.getDate()} de ${MESES[quando.getMonth()]}`}
          destaque={hasDist ? `${fmtKm(dist)} KM` : fmtDuration(time)}
          W={W}
        />
      );
    }
    switch (tpl) {
      case 'chao':
        return <ChaoCard n={n} coords={coords} story={story} halo={hl} W={W} />;
      case 'trajeto':
        return <TrajetoCard n={n} coords={coords} story={story} halo={hl} W={W} />;
      case 'gigante':
        return <GiganteCard n={n} story={story} halo={hl} W={W} />;
      case 'peito':
        return <PeitoCard n={n} W={W} />;
      case 'sticker':
        return (
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
            <Halo strength={hl} style={{ alignItems: 'center', gap: 18 }}>
              <StatsBlock stats={stats} />
              {coords.length > 1 ? <NeonRoute coords={coords} width={W * 0.75} height={routeH} strokeWidth={3.2} /> : null}
              <Brand />
            </Halo>
          </View>
        );
      case 'combo':
        // igual ao Strava: parciais à esquerda, resumo + trajeto à direita (no alto, para a foto aparecer embaixo)
        return (
          <View style={{ flex: 1, paddingHorizontal: 12, paddingTop: format === 'story' ? 44 : 18, flexDirection: 'row', alignItems: 'flex-start', gap: 10 }}>
            <Halo strength={hl} style={{ flex: 1.15 }}>
              <SplitsBlock title={splitBy === 'etapa' && lapRows.length ? 'Parciais por etapa' : 'Parciais por km'} rows={splitRows} max={format === 'story' ? 12 : 8} />
            </Halo>
            <Halo strength={hl} style={{ flex: 1, alignItems: 'center', gap: 10 }}>
              <StatsBlock stats={stats} big={false} />
              {coords.length > 1 ? <NeonRoute coords={coords} width={W * 0.36} height={W * 0.32} strokeWidth={2.2} /> : null}
              <Brand />
            </Halo>
          </View>
        );
      case 'dark':
        return (
          <View style={{ flex: 1, backgroundColor: C.bg, padding: 22, justifyContent: 'space-between' }}>
            <View>
              <Text style={{ color: C.neon, fontSize: 11, fontWeight: '900', letterSpacing: 1.5 }}>{typeLabel(a.type).toUpperCase()}</Text>
              <Text style={{ color: C.white, fontSize: 20, fontWeight: '900' }} numberOfLines={2}>
                {a.title}
              </Text>
              <Text style={{ color: C.muted, fontSize: 11, fontWeight: '700' }}>{fmtDateShort(a.start_ts)}</Text>
            </View>
            {coords.length > 1 ? (
              <View style={{ alignItems: 'center' }}>
                <NeonRoute coords={coords} width={W - 44} height={routeH + 20} strokeWidth={3.4} />
              </View>
            ) : null}
            {coords.length > 1 ? (
              <View style={{ flexDirection: 'row', gap: 10 }}>
                {stats.slice(0, 3).map(([l, v], i) => (
                  <View key={l} style={{ flex: 1, minWidth: 0 }}>
                    <Text style={{ color: C.muted, fontSize: 9, fontWeight: '800', letterSpacing: 1, textTransform: 'uppercase' }}>{l}</Text>
                    <Text adjustsFontSizeToFit numberOfLines={1} style={{ color: i === 0 ? C.neon : C.white, fontSize: 20, fontWeight: '900', fontVariant: ['tabular-nums'] }}>
                      {v}
                    </Text>
                  </View>
                ))}
              </View>
            ) : (
              // sem mapa: números grandes, um embaixo do outro, no centro
              <View style={{ gap: 14 }}>
                {stats.slice(0, 3).map(([l, v], i) => (
                  <View key={l}>
                    <Text style={{ color: C.muted, fontSize: 10, fontWeight: '800', letterSpacing: 1.5, textTransform: 'uppercase' }}>{l}</Text>
                    <Text adjustsFontSizeToFit numberOfLines={1} style={{ color: i === 0 ? C.neon : C.white, fontSize: 46, lineHeight: 50, fontWeight: '900', fontVariant: ['tabular-nums'] }}>
                      {v}
                    </Text>
                  </View>
                ))}
              </View>
            )}
            <Brand />
          </View>
        );
      case 'photo':
        return (
          <View style={{ flex: 1, backgroundColor: C.graphite }}>
            {photo ? <Image source={{ uri: photo }} style={{ position: 'absolute', width: '100%', height: '100%' }} contentFit="cover" /> : null}
            <Svg width={W} height={H} style={{ position: 'absolute' }}>
              <Defs>
                <SvgLinearGradient id="fade" x1="0" y1="0" x2="0" y2="1">
                  <Stop offset="0.45" stopColor="#000" stopOpacity={0} />
                  <Stop offset="1" stopColor="#000" stopOpacity={0.85} />
                </SvgLinearGradient>
              </Defs>
              <Rect width={W} height={H} fill="url(#fade)" />
            </Svg>
            <View style={{ flex: 1, justifyContent: 'flex-end', padding: 20, gap: 12 }}>
              {coords.length > 1 ? <NeonRoute coords={coords} width={120} height={80} strokeWidth={2.2} padding={8} /> : null}
              <StatsBlock stats={stats} big={false} align="flex-start" />
              <Brand />
            </View>
          </View>
        );
      case 'splits':
        return (
          <SplitsCard
            title={splitBy === 'etapa' && lapRows.length ? 'Parciais por etapa' : 'Parciais por km'}
            subtitle={`${fmtKm(dist)} km · ${fmtDuration(time)}${hasDist && paceType ? ` · ${fmtPace(paceFrom(dist, time))} /km` : ''}`}
            rows={splitRows}
            max={format === 'story' ? 21 : 12}
            halo={hl}
          />
        );
      case 'pr':
        return pr ? (
          <PRCard
            label={pr.label}
            time={pr.time}
            meters={pr.meters}
            others={prs.filter((e) => e !== pr).map((e) => e.label)}
            story={format === 'story'}
            halo={hl}
          />
        ) : null;
      case 'marcas':
        return <EffortsCard title={a.title} efforts={marcas.slice(0, format === 'story' ? 12 : 8)} halo={hl} />;
      case 'treino':
        if (guided) return <WorkoutCard name={guided.name} blocks={guided.blocks} laps={guided.laps} hideEnds={trecho === 'main'} halo={hl} />;
        return plan ? <WorkoutCard name={plan.name} blocks={plan.blocks} halo={hl} /> : null;
    }
  })();

  return (
    <ScrollView style={{ flex: 1, backgroundColor: C.bg }} contentContainerStyle={{ padding: S.md, gap: S.md, paddingBottom: 60, alignItems: 'center' }}>
      {/* fundo xadrez só na prévia do modelo transparente — não entra na imagem */}
      <Arte
        arteRef={ref}
        w={W}
        h={H}
        fundo={transparent ? 'transparent' : C.bg}
        atras={
          transparent ? (
            <View style={{ flex: 1, backgroundColor: '#3A3C40' }}>
              <Checker w={W} h={H} />
            </View>
          ) : null
        }
      >
        <SoLobo.Provider value={soLobo}>{canvas}</SoLobo.Provider>
      </Arte>

      <View style={{ alignSelf: 'stretch', gap: S.sm }}>
        <Label>Modelo</Label>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: S.sm }}>
          {CLEAN.filter((m) => !m.rota || coords.length > 1).map((m) => (
            <Chip key={m.key} label={m.label} active={tpl === m.key} onPress={() => setTpl(m.key)} />
          ))}
          <Chip label={coords.length > 1 ? 'Chão 3D' : 'Tempo neon'} active={tpl === 'chao'} onPress={() => setTpl('chao')} />
          {coords.length > 1 ? <Chip label="Trajeto neon" active={tpl === 'trajeto'} onPress={() => setTpl('trajeto')} /> : null}
          <Chip label="Número gigante" active={tpl === 'gigante'} onPress={() => setTpl('gigante')} />
          <Chip label="Número de peito" active={tpl === 'peito'} onPress={() => setTpl('peito')} />
          <Chip label="Transparente" active={tpl === 'sticker'} onPress={() => setTpl('sticker')} />
          <Chip label="Escuro" active={tpl === 'dark'} onPress={() => setTpl('dark')} />
          <Chip label="Sobre foto" icon="photo" active={tpl === 'photo'} onPress={() => (photo ? setTpl('photo') : void pickPhoto())} />
          {prs.length ? <Chip label="🏆 Recorde" active={tpl === 'pr'} onPress={() => setTpl('pr')} /> : null}
          {(sp.length > 1 || lapRows.length > 1) && coords.length > 1 ? <Chip label="Parciais + resumo" active={tpl === 'combo'} onPress={() => setTpl('combo')} /> : null}
          {sp.length > 1 || lapRows.length > 1 ? <Chip label="Parciais por km" active={tpl === 'splits'} onPress={() => setTpl('splits')} /> : null}
          {marcas.length ? <Chip label="Marcas" active={tpl === 'marcas'} onPress={() => setTpl('marcas')} /> : null}
          {guided || saved.length ? <Chip label="Treino" active={tpl === 'treino'} onPress={() => setTpl('treino')} /> : null}
        </ScrollView>
        {tpl !== 'pr' && tpl !== 'peito' ? (
          <>
            <Label>Assinatura</Label>
            <Row style={{ gap: S.sm }}>
              {[false, true].map((v) => (
                <Chip
                  key={String(v)}
                  label={v ? 'Só o lobo' : 'Lobo + nome'}
                  active={soLobo === v}
                  onPress={() => {
                    setSoLobo(v);
                    kvSet('shareSoLobo', v);
                  }}
                />
              ))}
            </Row>
          </>
        ) : null}
        {tpl === 'treino' && !guided && saved.length ? (
          <>
            <Label>Qual treino</Label>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: S.sm }}>
              {saved.map((w) => (
                <Chip key={w.id} label={w.name} active={plan?.id === w.id} onPress={() => setWid(w.id)} />
              ))}
            </ScrollView>
          </>
        ) : null}
        {transparent && !limpo && tpl !== 'peito' ? (
          <>
            <Label>Sombra atrás (para fotos claras)</Label>
            <Row style={{ gap: S.sm }}>
              <Chip label="Sem" active={halo === 0} onPress={() => setHalo(0)} />
              <Chip label="Suave" active={halo === 0.35} onPress={() => setHalo(0.35)} />
              <Chip label="Forte" active={halo === 0.6} onPress={() => setHalo(0.6)} />
            </Row>
          </>
        ) : null}
        {tpl === 'pr' && prs.length > 1 ? (
          <>
            <Label>Qual recorde</Label>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: S.sm }}>
              {prs.map((e, i) => (
                <Chip key={e.label} label={e.label} active={i === Math.min(prIdx, prs.length - 1)} onPress={() => setPrIdx(i)} />
              ))}
            </ScrollView>
          </>
        ) : null}
        {(tpl === 'splits' || tpl === 'combo') && lapRows.length > 1 && sp.length > 1 ? (
          <Row style={{ gap: S.sm }}>
            <Chip label="Por etapa" active={splitBy === 'etapa'} onPress={() => setSplitBy('etapa')} />
            <Chip label="Por km" active={splitBy === 'km'} onPress={() => setSplitBy('km')} />
          </Row>
        ) : null}
        {tpl === 'splits' || tpl === 'pr' || tpl === 'marcas' || tpl === 'treino' ? (
          <>
            <Label>Fundo</Label>
            <Row style={{ gap: S.sm }}>
              <Chip label="Transparente (PNG)" active={clear} onPress={() => setClear(true)} />
              <Chip label="Escuro" active={!clear} onPress={() => setClear(false)} />
            </Row>
          </>
        ) : null}
        {total > 0 && tpl !== 'pr' ? (
          <>
            <Label>Trecho</Label>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: S.sm }}>
              <Chip label="Treino todo" active={trecho === 'all'} onPress={() => setTrecho('all')} />
              {ends ? <Chip label="Sem aquecimento e desaquecimento" active={trecho === 'main'} onPress={() => setTrecho('main')} /> : null}
              <Chip label="Escolher trecho" active={trecho === 'custom'} onPress={startCustom} />
            </ScrollView>
            {trecho === 'custom' ? (
              <View style={{ gap: S.sm }}>
                <KmStepper label="Começa no km" value={from} min={0} max={Math.max(0, to - 200)} onChange={setFrom} />
                <KmStepper label="Termina no km" value={to} min={from + 200} max={total} onChange={setTo} />
              </View>
            ) : null}
          </>
        ) : null}
        <Label>Formato</Label>
        <Row style={{ gap: S.sm }}>
          <Chip label="Story 9:16" active={format === 'story'} onPress={() => setFormat('story')} />
          <Chip label="Feed 4:5" active={format === 'feed'} onPress={() => setFormat('feed')} />
          {tpl === 'photo' ? <Chip label="Trocar foto" onPress={() => void pickPhoto()} /> : null}
        </Row>
      </View>

      <View style={{ alignSelf: 'stretch', gap: S.sm }}>
        {busy ? <ActivityIndicator color={C.neon} /> : null}
        <Button title="Compartilhar (Instagram, WhatsApp…)" icon="square.and.arrow.up" onPress={onShare} disabled={busy} />
        <Button title="Salvar na galeria" icon="square.and.arrow.down" variant="secondary" onPress={onSave} disabled={busy} />
      </View>
    </ScrollView>
  );
}

const TS = { textShadowColor: 'rgba(0,0,0,0.6)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 6 } as const;

function StatsBlock({ stats, big = true, align = 'center' }: { stats: [string, string][]; big?: boolean; align?: 'center' | 'flex-start' }) {
  return (
    <View style={{ gap: big ? 10 : 6, alignItems: align }}>
      {stats.map(([l, v]) => (
        <View key={l} style={{ alignItems: align }}>
          <Text style={{ color: C.white, opacity: 0.9, fontSize: 10, fontWeight: '800', letterSpacing: 1.2, textTransform: 'uppercase', ...TS }}>{l}</Text>
          <Text style={{ color: C.white, fontSize: big ? 30 : 22, fontWeight: '900', fontVariant: ['tabular-nums'], letterSpacing: -0.5, ...TS }}>{v}</Text>
        </View>
      ))}
    </View>
  );
}

function KmStepper({ label, value, min, max, onChange }: { label: string; value: number; min: number; max: number; onChange: (v: number) => void }) {
  const set = (d: number) => onChange(Math.min(max, Math.max(min, Math.round((value + d) / 100) * 100)));
  return (
    <Row style={{ gap: 6, alignItems: 'center' }}>
      <Text style={{ color: C.muted, fontWeight: '700', width: 104 }}>{label}</Text>
      <Chip label="−0,5" onPress={() => set(-500)} />
      <Chip label="−0,1" onPress={() => set(-100)} />
      <Text style={{ color: C.white, fontWeight: '900', fontSize: 18, minWidth: 54, textAlign: 'center', fontVariant: ['tabular-nums'] }}>{(value / 1000).toFixed(1).replace('.', ',')}</Text>
      <Chip label="+0,1" onPress={() => set(100)} />
      <Chip label="+0,5" onPress={() => set(500)} />
    </Row>
  );
}
