// Compartilhar um treino planejado (ex.: "Treino de tiros — Aquecimento 1 km pace 10:00 / 7× Tiro 400 m pace 3:30")
// como imagem PNG recortada (fundo transparente) ou com fundo escuro.
import * as MediaLibrary from 'expo-media-library';
import { useLocalSearchParams } from 'expo-router';
import * as Sharing from 'expo-sharing';
import { useRef, useState, type ComponentRef } from 'react';
import { ActivityIndicator, Alert, ScrollView, View } from 'react-native';
import { captureRef } from 'react-native-view-shot';

import { Checker, WorkoutCard, type HaloLevel } from '@/components/ShareCards';
import { Button, Chip, Label, Row } from '@/components/ui';
import { C, S } from '@/lib/theme';
import { getWorkout } from '@/lib/workouts';

const W = 300;

export default function ShareWorkout() {
  const w = getWorkout(useLocalSearchParams<{ id: string }>().id);
  const [format, setFormat] = useState<'story' | 'feed'>('story');
  const [clear, setClear] = useState(true);
  const [halo, setHalo] = useState<HaloLevel>(0.35);
  const [busy, setBusy] = useState(false);
  const ref = useRef<ComponentRef<typeof View>>(null);
  if (!w) return null;
  const H = format === 'story' ? (W * 16) / 9 : (W * 5) / 4;

  const capture = () =>
    captureRef(ref, { format: clear ? 'png' : 'jpg', quality: 0.95, width: 1080, height: Math.round((1080 * H) / W), result: 'tmpfile' });

  const onShare = async () => {
    setBusy(true);
    try {
      const uri = await capture();
      await Sharing.shareAsync(uri, { mimeType: clear ? 'image/png' : 'image/jpeg', UTI: clear ? 'public.png' : 'public.jpeg' });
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
      await MediaLibrary.Asset.create(await capture());
      Alert.alert(
        'Salvo na galeria!',
        clear ? 'No Instagram, abra o story com uma foto sua e toque no ícone de figurinha > foto da galeria para colar o treino por cima.' : 'Agora é só postar.',
      );
    } catch (e) {
      Alert.alert('Erro', e instanceof Error ? e.message : 'Não foi possível salvar.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <ScrollView style={{ flex: 1, backgroundColor: C.bg }} contentContainerStyle={{ padding: S.md, gap: S.md, paddingBottom: 60, alignItems: 'center' }}>
      <View style={{ width: W, height: H, borderRadius: 12, overflow: 'hidden', backgroundColor: clear ? '#3A3C40' : C.bg }}>
        {clear ? <Checker w={W} h={H} /> : null}
        <View ref={ref} collapsable={false} style={{ width: W, height: H, backgroundColor: clear ? 'transparent' : C.bg }}>
          <WorkoutCard name={w.name} blocks={w.blocks} halo={clear ? halo : 0} />
        </View>
      </View>
      <View style={{ alignSelf: 'stretch', gap: S.sm }}>
        <Label>Fundo</Label>
        <Row style={{ gap: S.sm }}>
          <Chip label="Transparente (PNG)" active={clear} onPress={() => setClear(true)} />
          <Chip label="Escuro" active={!clear} onPress={() => setClear(false)} />
        </Row>
        {clear ? (
          <>
            <Label>Sombra atrás (para fotos claras)</Label>
            <Row style={{ gap: S.sm }}>
              <Chip label="Sem" active={halo === 0} onPress={() => setHalo(0)} />
              <Chip label="Suave" active={halo === 0.35} onPress={() => setHalo(0.35)} />
              <Chip label="Forte" active={halo === 0.6} onPress={() => setHalo(0.6)} />
            </Row>
          </>
        ) : null}
        <Label>Formato</Label>
        <Row style={{ gap: S.sm }}>
          <Chip label="Story 9:16" active={format === 'story'} onPress={() => setFormat('story')} />
          <Chip label="Feed 4:5" active={format === 'feed'} onPress={() => setFormat('feed')} />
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
