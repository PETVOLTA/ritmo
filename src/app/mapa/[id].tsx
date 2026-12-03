// Mapa em tela cheia de um treino (meu: /mapa/12 · da Matilha: /mapa/c-<id>).
import { Stack, useLocalSearchParams } from 'expo-router';
import { useMemo } from 'react';
import { View } from 'react-native';

import { RouteMap } from '@/components/RouteMap';
import { getTrack } from '@/lib/db';
import { cloudActivity, useAsync } from '@/lib/social';
import type { LatLon } from '@/lib/social-geo';
import { C } from '@/lib/theme';

export default function MapaTelaCheia() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const isCloud = id.startsWith('c-');
  const local = useMemo(() => {
    if (isCloud) return [];
    const m = new Map<number, LatLon[]>();
    getTrack(Number(id)).forEach((p) => {
      if (!m.has(p[5])) m.set(p[5], []);
      m.get(p[5])!.push([p[1], p[2]]);
    });
    return [...m.values()].filter((x) => x.length > 1);
  }, [id, isCloud]);
  const cloud = useAsync(() => (isCloud ? cloudActivity(id.slice(2)) : Promise.resolve(null)), [id]);
  const segments = isCloud ? (cloud.data?.route ?? []) : local;
  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <Stack.Screen options={{ title: 'Mapa' }} />
      <RouteMap segments={segments} height="100%" />
    </View>
  );
}
