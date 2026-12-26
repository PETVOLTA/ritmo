// Peças da Matilha: avatar, card do feed, botão de uivo.
import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import * as Haptics from 'expo-haptics';

import { Text } from '@/components/Text';
import { RouteSvg } from '@/components/charts';
import { Icon, Stat, styles as ui } from '@/components/ui';
import { fmtDuration, fmtKm, fmtPace, fmtSpeed, paceFrom } from '@/lib/geo';
import { type Athlete, type Challenge, type FeedItem, follow, toggleKudo, unfollow } from '@/lib/social';
import { C, F, S } from '@/lib/theme';
import { isPaceType, typeIcon, typeLabel } from '@/lib/types';
import { fmtDate } from '@/lib/useData';

export function initials(name?: string | null) {
  const parts = (name ?? '?').trim().split(/\s+/);
  return ((parts[0]?.[0] ?? '?') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase();
}

export function Avatar({ athlete, size = 40, ring }: { athlete: Pick<Athlete, 'name'> | null; size?: number; ring?: boolean }) {
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: C.graphite,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: ring ? 2 : 0,
        borderColor: C.neon,
      }}>
      <Text style={{ color: C.white, fontWeight: '900', fontSize: size * 0.38 }}>{initials(athlete?.name)}</Text>
    </View>
  );
}

export function AthleteRow({ athlete, right, onPress }: { athlete: Athlete | null; right?: React.ReactNode; onPress?: () => void }) {
  return (
    <Pressable onPress={onPress ?? (() => athlete && router.push(`/social/atleta/${athlete.id}`))} style={{ flexDirection: 'row', alignItems: 'center', gap: S.sm, paddingVertical: 6 }}>
      <Avatar athlete={athlete} />
      <View style={{ flex: 1 }}>
        <Text style={[F.h2, { color: C.white }]} numberOfLines={1}>
          {athlete?.name ?? 'Atleta'}
        </Text>
        {athlete?.username || athlete?.city ? (
          <Text style={{ color: C.muted, fontSize: 13 }} numberOfLines={1}>
            {[athlete.username ? `@${athlete.username}` : null, athlete.city].filter(Boolean).join(' · ')}
          </Text>
        ) : null}
      </View>
      {right}
    </Pressable>
  );
}

/** Uivo = curtida da Matilha 🐺 */
export function HowlButton({ item, onChange }: { item: Pick<FeedItem, 'id' | 'kudos' | 'kudoed' | 'user_id'>; onChange?: (on: boolean) => void }) {
  const [on, setOn] = useState(item.kudoed);
  const [count, setCount] = useState(item.kudos);
  const [busy, setBusy] = useState(false);
  const toggle = async () => {
    if (busy) return;
    const next = !on;
    setOn(next);
    setCount((c) => c + (next ? 1 : -1));
    void Haptics.impactAsync(next ? Haptics.ImpactFeedbackStyle.Medium : Haptics.ImpactFeedbackStyle.Light);
    setBusy(true);
    try {
      await toggleKudo(item.id, next);
      onChange?.(next);
    } catch {
      setOn(!next);
      setCount((c) => c + (next ? -1 : 1));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Pressable onPress={toggle} hitSlop={8} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 6, paddingHorizontal: 12, borderRadius: 99, backgroundColor: on ? C.neonDim : C.graphite }}>
      {busy ? <ActivityIndicator size="small" color={C.neon} /> : <Icon name={on ? 'pawprint.fill' : 'pawprint'} size={18} color={on ? C.neon : C.white} />}
      <Text style={{ color: on ? C.neon : C.white, fontWeight: '800' }}>{count > 0 ? `${count} ${count === 1 ? 'uivo' : 'uivos'}` : 'Uivar'}</Text>
    </Pressable>
  );
}

export function FeedCard({ item, onOpen }: { item: FeedItem; onOpen?: () => void }) {
  const coords = item.route?.flat() ?? [];
  const hasDistance = item.distance > 0;
  const open = onOpen ?? (() => router.push(`/social/treino/${item.id}`));
  return (
    <Pressable onPress={open} style={({ pressed }) => [ui.card, { gap: S.md, opacity: pressed ? 0.9 : 1 }]}>
      <Pressable onPress={() => router.push(`/social/atleta/${item.user_id}`)} style={{ flexDirection: 'row', alignItems: 'center', gap: S.sm }}>
        <Avatar athlete={item.athlete} />
        <View style={{ flex: 1 }}>
          <Text style={[F.h2, { color: C.white }]} numberOfLines={1}>
            {item.athlete?.name ?? 'Atleta'}
          </Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <Icon name={typeIcon(item.type)} size={12} color={C.neon} />
            <Text style={{ color: C.muted, fontSize: 13, fontWeight: '600' }}>
              {typeLabel(item.type)} · {fmtDate(item.start_ts)}
            </Text>
          </View>
        </View>
        {item.visibility === 'private' ? <Icon name="lock.fill" size={14} color={C.muted} /> : null}
      </Pressable>

      <Text style={[F.title, { color: C.white, fontSize: 19 }]} numberOfLines={2}>
        {item.title}
      </Text>

      <View style={{ flexDirection: 'row', gap: S.lg }}>
        {hasDistance ? <Stat label="Distância" value={fmtKm(item.distance)} unit="km" /> : null}
        {hasDistance ? (
          isPaceType(item.type) ? (
            <Stat label="Pace" value={fmtPace(paceFrom(item.distance, item.moving_time))} unit="/km" />
          ) : (
            <Stat label="Velocidade" value={fmtSpeed(item.distance / Math.max(1, item.moving_time))} unit="km/h" />
          )
        ) : null}
        <Stat label="Tempo" value={fmtDuration(item.moving_time)} />
      </View>

      {coords.length > 1 ? (
        <View style={{ height: 160, borderRadius: 12, backgroundColor: C.bg, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
          <RouteSvg coords={coords} width={320} height={150} strokeWidth={3.5} padding={14} />
        </View>
      ) : null}

      {item.sprint100 ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Icon name="bolt.fill" size={14} color={C.warn} />
          <Text style={{ color: C.white, fontWeight: '700' }}>Caçada 100 m: ~{item.sprint100.toFixed(1)} s</Text>
        </View>
      ) : null}

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.sm }}>
        <HowlButton item={item} />
        <Pressable onPress={open} hitSlop={8} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 6, paddingHorizontal: 12, borderRadius: 99, backgroundColor: C.graphite }}>
          <Icon name="bubble.left" size={17} color={C.white} />
          <Text style={{ color: C.white, fontWeight: '800' }}>{item.comments > 0 ? item.comments : 'Comentar'}</Text>
        </Pressable>
      </View>
    </Pressable>
  );
}

export function FollowButton({ id, initial, onChange }: { id: string; initial: boolean; onChange?: (on: boolean) => void }) {
  const [on, setOn] = useState(initial);
  const [busy, setBusy] = useState(false);
  return (
    <Pressable
      disabled={busy}
      onPress={async () => {
        setBusy(true);
        try {
          if (on) await unfollow(id);
          else await follow(id);
          setOn(!on);
          onChange?.(!on);
        } finally {
          setBusy(false);
        }
      }}
      style={{ paddingHorizontal: 14, paddingVertical: 8, borderRadius: 99, backgroundColor: on ? C.graphite : C.neon, minWidth: 92, alignItems: 'center' }}>
      {busy ? (
        <ActivityIndicator size="small" color={on ? C.white : C.bg} />
      ) : (
        <Text style={{ color: on ? C.white : C.bg, fontWeight: '900' }}>{on ? 'Seguindo' : 'Seguir'}</Text>
      )}
    </Pressable>
  );
}


// ---------- X1 ----------
export function challengeTitle(c: Challenge, segName?: string) {
  if (c.segment_id) return segName ? `Trajeto ${segName}` : 'Trajeto do Território';
  return c.distance_m ? `${c.distance_m < 1000 ? `${c.distance_m} m` : `${fmtKm(c.distance_m, c.distance_m % 1000 ? 1 : 0)} km`}` : 'X1';
}
export function challengeWhen(c: Challenge) {
  const s = new Date(c.starts_at);
  const e = new Date(c.ends_at);
  const f = (d: Date) => d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
  const h = (d: Date) => d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  return f(s) === f(e) ? `${f(s)} · ${h(s)}–${h(e)}` : `${f(s)} ${h(s)} até ${f(e)} ${h(e)}`;
}

