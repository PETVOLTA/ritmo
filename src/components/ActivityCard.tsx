import { router } from 'expo-router';
import { Pressable, View } from 'react-native';

import { Text } from '@/components/Text';
import { RouteSvg } from '@/components/charts';
import { SeloTipo } from '@/components/tipo';
import { Icon, Stat, styles as ui } from '@/components/ui';
import { fmtDuration, fmtKm, fmtPace, fmtSpeed, paceFrom } from '@/lib/geo';
import { C, F, S } from '@/lib/theme';
import { isPaceType, typeIcon, typeLabel, type Activity } from '@/lib/types';
import { fmtDate } from '@/lib/useData';

export function ActivityCard({ a }: { a: Activity }) {
  const coords: [number, number][] = a.preview ? JSON.parse(a.preview) : [];
  const hasDistance = a.distance > 0;
  return (
    <Pressable
      onPress={() => router.push(`/activity/${a.id}`)}
      style={({ pressed }) => [ui.card, { gap: S.md, opacity: pressed ? 0.85 : 1 }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.sm }}>
        <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: C.neonDim, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name={typeIcon(a.type)} size={20} color={C.neon} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[F.h2, { color: C.white }]} numberOfLines={1}>
            {a.title}
          </Text>
          <Text style={{ color: C.muted, fontSize: 13, fontWeight: '600' }}>
            {typeLabel(a.type)} · {fmtDate(a.start_ts)}
          </Text>
        </View>
        {a.tipo && (a.type === 'run' || a.type === 'treadmill') ? <SeloTipo tipo={a.tipo} /> : null}
        {a.avg_hr ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <Icon name="heart.fill" size={14} color={C.hr} />
            <Text style={{ color: C.white, fontWeight: '800' }}>{a.avg_hr}</Text>
          </View>
        ) : null}
      </View>

      <View style={{ flexDirection: 'row', gap: S.lg }}>
        {hasDistance ? <Stat label="Distância" value={fmtKm(a.distance)} unit="km" /> : null}
        {hasDistance ? (
          isPaceType(a.type) ? (
            <Stat label="Pace" value={fmtPace(paceFrom(a.distance, a.moving_time))} unit="/km" />
          ) : (
            <Stat label="Velocidade" value={fmtSpeed(a.distance / Math.max(1, a.moving_time))} unit="km/h" />
          )
        ) : null}
        <Stat label="Tempo" value={fmtDuration(a.moving_time)} />
        {!hasDistance && a.calories ? <Stat label="Calorias" value={String(Math.round(a.calories))} unit="kcal" /> : null}
      </View>

      {coords.length > 1 ? (
        <View style={{ height: 150, borderRadius: 12, backgroundColor: C.bg, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
          <RouteSvg coords={coords} width={320} height={140} strokeWidth={3.5} padding={14} />
        </View>
      ) : null}
    </Pressable>
  );
}
