// Gerador de imagens para Instagram (story 9:16 ou feed 4:5), no estilo dos cards do Strava.
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import * as MediaLibrary from 'expo-media-library';
import { useLocalSearchParams } from 'expo-router';
import * as Sharing from 'expo-sharing';
import { useMemo, useRef, useState, type ComponentRef } from 'react';
import { ActivityIndicator, Alert, ScrollView, Text, View } from 'react-native';
import Svg, { Defs, LinearGradient as SvgLinearGradient, Rect, Stop } from 'react-native-svg';
import { captureRef } from 'react-native-view-shot';

import { BRAND_FONT } from '@/components/Brand';
import { RouteSvg } from '@/components/charts';
import { Button, Chip, Label, Row } from '@/components/ui';
import { getActivity, getTrack } from '@/lib/db';
import { fmtDuration, fmtKm, fmtPace, fmtSpeed, paceFrom, previewCoords, splits } from '@/lib/geo';
import { C, S } from '@/lib/theme';
import { isPaceType, typeLabel } from '@/lib/types';
import { fmtDateShort } from '@/lib/useData';

type Template = 'sticker' | 'dark' | 'photo' | 'splits';
type Format = 'story' | 'feed';

const W = 300; // largura da prévia; a exportação sai em 1080 px

export default function Share() {
  const id = Number(useLocalSearchParams<{ id: string }>().id);
  const a = getActivity(id);
  const track = useMemo(() => getTrack(id), [id]);
  const coords = useMemo(() => previewCoords(track, 600), [track]);
  const [tpl, setTpl] = useState<Template>(coords.length > 1 ? 'sticker' : 'dark');
  const [format, setFormat] = useState<Format>('story');
  const [photo, setPhoto] = useState<string | null>(a?.photo_uri ?? null);
  const [busy, setBusy] = useState(false);
  const ref = useRef<ComponentRef<typeof View>>(null);

  if (!a) return null;
  const H = format === 'story' ? (W * 16) / 9 : (W * 5) / 4;
  const paceType = isPaceType(a.type);
  const hasDist = a.distance > 0;
  const stats: [string, string][] = [
    ...(hasDist ? ([['Distância', `${fmtKm(a.distance)} km`]] as [string, string][]) : []),
    ...(hasDist
      ? ([[paceType ? 'Pace' : 'Velocidade', paceType ? `${fmtPace(paceFrom(a.distance, a.moving_time))} /km` : `${fmtSpeed(a.distance / a.moving_time)} km/h`]] as [string, string][])
      : []),
    ['Tempo', fmtDuration(a.moving_time)],
    ...(!hasDist && a.avg_hr ? ([['FC média', `${a.avg_hr} bpm`]] as [string, string][]) : []),
    ...(!hasDist ? ([['Calorias', `${Math.round(a.calories)} kcal`]] as [string, string][]) : []),
  ];
  const sp = splits(track, a.type).filter((s) => s.distance >= 999);

  const capture = async () => {
    const width = 1080;
    const height = Math.round((1080 * H) / W);
    return captureRef(ref, { format: tpl === 'sticker' ? 'png' : 'jpg', quality: 0.95, width, height, result: 'tmpfile' });
  };

  const onShare = async () => {
    setBusy(true);
    try {
      const uri = await capture();
      await Sharing.shareAsync(uri, { mimeType: tpl === 'sticker' ? 'image/png' : 'image/jpeg', UTI: tpl === 'sticker' ? 'public.png' : 'public.jpeg' });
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
        Alert.alert('Sem acesso às fotos', 'Libere em Ajustes > Ritmo > Fotos.');
        return;
      }
      const uri = await capture();
      await MediaLibrary.Asset.create(uri);
      Alert.alert(
        'Salvo na galeria!',
        tpl === 'sticker'
          ? 'No Instagram, abra o story com uma foto sua e toque no ícone de figurinha > foto da galeria para colar o trajeto por cima.'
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
    switch (tpl) {
      case 'sticker':
        return (
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 18 }}>
            <StatsBlock stats={stats} />
            {coords.length > 1 ? <RouteSvg coords={coords} width={W * 0.75} height={routeH} strokeWidth={4} showEnds={false} /> : null}
            <Brand />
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
                <RouteSvg coords={coords} width={W - 44} height={routeH + 20} strokeWidth={4} />
              </View>
            ) : null}
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              {stats.slice(0, 3).map(([l, v], i) => (
                <View key={l}>
                  <Text style={{ color: C.muted, fontSize: 9, fontWeight: '800', letterSpacing: 1, textTransform: 'uppercase' }}>{l}</Text>
                  <Text style={{ color: i === 0 ? C.neon : C.white, fontSize: 20, fontWeight: '900', fontVariant: ['tabular-nums'] }}>{v}</Text>
                </View>
              ))}
            </View>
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
              {coords.length > 1 ? <RouteSvg coords={coords} width={120} height={80} strokeWidth={3} padding={2} showEnds={false} /> : null}
              <StatsBlock stats={stats} big={false} align="flex-start" />
              <Brand />
            </View>
          </View>
        );
      case 'splits':
        return (
          <View style={{ flex: 1, backgroundColor: C.bg, padding: 22, gap: 14, justifyContent: 'center' }}>
            <Text style={{ color: C.neon, fontSize: 11, fontWeight: '900', letterSpacing: 1.5 }}>PARCIAIS</Text>
            <Text style={{ color: C.white, fontSize: 30, fontWeight: '900' }}>
              {fmtKm(a.distance)} km · {fmtDuration(a.moving_time)}
            </Text>
            <View style={{ gap: 5 }}>
              {(() => {
                const shown = sp.slice(0, format === 'story' ? 21 : 12);
                const vals = shown.map((s) => s.time);
                const mx = Math.max(...vals);
                const mn = Math.min(...vals);
                return shown.map((s) => {
                  const f = mx === mn ? 1 : 0.4 + 0.6 * ((mx - s.time) / (mx - mn));
                  return (
                    <Row key={s.km} style={{ gap: 8 }}>
                      <Text style={{ width: 20, color: C.muted, fontWeight: '800', fontSize: 11 }}>{s.km}</Text>
                      <View style={{ flex: 1 }}>
                        <View style={{ width: `${f * 100}%`, height: 16, borderRadius: 4, backgroundColor: s.time === mn ? C.neon : C.graphite }} />
                      </View>
                      <Text style={{ width: 44, textAlign: 'right', color: C.white, fontWeight: '800', fontSize: 12, fontVariant: ['tabular-nums'] }}>
                        {paceType ? fmtPace(s.time) : fmtSpeed(1000 / s.time)}
                      </Text>
                    </Row>
                  );
                });
              })()}
            </View>
            <Brand />
          </View>
        );
    }
  })();

  return (
    <ScrollView style={{ flex: 1, backgroundColor: C.bg }} contentContainerStyle={{ padding: S.md, gap: S.md, paddingBottom: 60, alignItems: 'center' }}>
      {/* fundo xadrez só na prévia do modelo transparente — não entra na imagem */}
      <View style={{ width: W, height: H, borderRadius: 12, overflow: 'hidden', backgroundColor: tpl === 'sticker' ? '#3A3C40' : C.bg }}>
        {tpl === 'sticker' ? <Checker w={W} h={H} /> : null}
        <View ref={ref} collapsable={false} style={{ width: W, height: H, backgroundColor: tpl === 'sticker' ? 'transparent' : C.bg }}>
          {canvas}
        </View>
      </View>

      <View style={{ alignSelf: 'stretch', gap: S.sm }}>
        <Label>Modelo</Label>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: S.sm }}>
          {coords.length > 1 ? <Chip label="Transparente" active={tpl === 'sticker'} onPress={() => setTpl('sticker')} /> : null}
          <Chip label="Escuro" active={tpl === 'dark'} onPress={() => setTpl('dark')} />
          <Chip label="Sobre foto" icon="photo" active={tpl === 'photo'} onPress={() => (photo ? setTpl('photo') : void pickPhoto())} />
          {sp.length > 1 ? <Chip label="Parciais" active={tpl === 'splits'} onPress={() => setTpl('splits')} /> : null}
        </ScrollView>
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

function StatsBlock({ stats, big = true, align = 'center' }: { stats: [string, string][]; big?: boolean; align?: 'center' | 'flex-start' }) {
  return (
    <View style={{ gap: big ? 10 : 6, alignItems: align }}>
      {stats.map(([l, v]) => (
        <View key={l} style={{ alignItems: align }}>
          <Text style={{ color: C.white, opacity: 0.8, fontSize: 10, fontWeight: '800', letterSpacing: 1.2, textTransform: 'uppercase' }}>{l}</Text>
          <Text style={{ color: C.white, fontSize: big ? 30 : 22, fontWeight: '900', fontVariant: ['tabular-nums'], letterSpacing: -0.5 }}>{v}</Text>
        </View>
      ))}
    </View>
  );
}

function Brand() {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <Image source={require('../../../assets/images/wolf-small.png')} style={{ width: 22, height: 21 }} contentFit="contain" />
      <Text style={{ fontFamily: BRAND_FONT, color: C.white, fontSize: 15, fontStyle: 'italic' }}>
        FLOW<Text style={{ color: C.neon }}>RITMO</Text>
      </Text>
    </View>
  );
}

function Checker({ w, h }: { w: number; h: number }) {
  const size = 12;
  const cells = [];
  for (let y = 0; y < h / size; y++) for (let x = 0; x < w / size; x++) if ((x + y) % 2) cells.push(<Rect key={`${x}-${y}`} x={x * size} y={y * size} width={size} height={size} fill="#2A2C30" />);
  return (
    <Svg width={w} height={h} style={{ position: 'absolute' }}>
      {cells}
    </Svg>
  );
}
