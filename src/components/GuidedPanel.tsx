// Painel do treino guiado durante a gravação: barra de evolução por etapa, etapa atual e pace contra o alvo.
import { Pressable, View } from 'react-native';

import { Text } from '@/components/Text';
import { Icon } from '@/components/ui';
import type { GuidedView } from '@/lib/guided';
import { C } from '@/lib/theme';
import { paceText } from '@/lib/workouts';

export function EvolutionBar({ v }: { v: GuidedView }) {
  return (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: 'row', gap: 3, height: 12 }}>
        {v.segs.map((s, i) => (
          <View key={i} style={{ flex: s.flex, borderRadius: 4, backgroundColor: C.graphite, overflow: 'hidden' }}>
            <View style={{ width: `${Math.round(s.fill * 100)}%`, height: '100%', backgroundColor: s.color }} />
          </View>
        ))}
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Text style={{ color: C.muted, fontWeight: '700', fontSize: 13 }}>Evolução do treino</Text>
        <Text style={{ color: C.white, fontWeight: '900', fontSize: 13 }}>{Math.round(v.progress * 100)}%</Text>
      </View>
    </View>
  );
}

export function GuidedPanel({ v, pace, onSkip }: { v: GuidedView; pace: number | null; onSkip: () => void }) {
  const st = v.status;
  const box = st === 'slow' ? '#3A2508' : st === 'fast' ? '#11233D' : '#0E2A14';
  const fg = st === 'slow' ? C.warn : st === 'fast' ? '#7AB8FF' : C.neon;
  const msg = st === 'slow' ? 'Acelere ↑' : st === 'fast' ? 'Segura ↓' : st === 'ok' ? 'No ritmo ✓' : 'Medindo…';
  return (
    <View style={{ gap: 10 }}>
      <EvolutionBar v={v} />
      <View style={{ backgroundColor: C.card, borderRadius: 22, padding: 16, gap: 12 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <View style={{ backgroundColor: v.color, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 5 }}>
            <Text style={{ color: C.bg, fontWeight: '900', fontSize: 13, letterSpacing: 1.5 }}>{v.label}</Text>
          </View>
          {!v.finished ? (
            <Pressable onPress={onSkip} hitSlop={10} accessibilityLabel="Pular etapa" style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <Text style={{ color: C.muted, fontWeight: '800' }}>Pular</Text>
              <Icon name="forward.end.fill" size={14} color={C.muted} />
            </Pressable>
          ) : null}
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
          <Text style={{ color: C.white, fontSize: 64, fontWeight: '900', letterSpacing: -2, fontVariant: ['tabular-nums'] }}>{v.remaining}</Text>
          <Text style={{ color: C.muted, fontSize: 18, fontWeight: '800' }}>{v.remainingUnit}</Text>
        </View>
        {v.detail ? <Text style={{ color: v.color, fontSize: 22, fontWeight: '900' }}>{v.detail}</Text> : null}
        {v.manual ? (
          <Pressable
            onPress={onSkip}
            accessibilityLabel="Terminei a estação"
            style={{ backgroundColor: v.color, borderRadius: 18, paddingVertical: 20, alignItems: 'center', flexDirection: 'row', justifyContent: 'center', gap: 10 }}>
            <Icon name="checkmark.circle.fill" size={26} color={C.bg} />
            <Text style={{ color: C.bg, fontSize: 22, fontWeight: '900', letterSpacing: 0.5 }}>TERMINEI</Text>
          </Pressable>
        ) : null}
        {!v.finished && !v.manual ? (
          <View style={{ height: 8, borderRadius: 4, backgroundColor: C.graphite, overflow: 'hidden' }}>
            <View style={{ width: `${Math.round(v.stepProgress * 100)}%`, height: '100%', backgroundColor: v.color }} />
          </View>
        ) : null}
        {v.target ? (
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ flex: 1, backgroundColor: box, borderRadius: 16, padding: 12 }}>
              <Text style={{ color: fg, fontSize: 11, fontWeight: '800', letterSpacing: 1.5 }}>PACE ATUAL</Text>
              <Text style={{ color: fg, fontSize: 30, fontWeight: '900', fontVariant: ['tabular-nums'] }}>{pace ? paceText(pace) : '--:--'}</Text>
              <Text style={{ color: fg, fontWeight: '800', fontSize: 13 }}>{msg}</Text>
            </View>
            <View style={{ flex: 1, borderRadius: 16, padding: 12, borderWidth: 1, borderColor: C.graphite }}>
              <Text style={{ color: C.muted, fontSize: 11, fontWeight: '800', letterSpacing: 1.5 }}>ALVO</Text>
              <Text style={{ color: C.white, fontSize: 30, fontWeight: '900', fontVariant: ['tabular-nums'] }}>{paceText(v.target)}</Text>
              <Text style={{ color: C.muted, fontWeight: '700', fontSize: 13 }}>{v.range}</Text>
            </View>
          </View>
        ) : null}
      </View>
      {v.next ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#11233D', borderRadius: 14, padding: 12 }}>
          <Icon name="arrow.right" size={18} color="#7AB8FF" />
          <Text style={{ color: C.white, fontWeight: '800', flex: 1 }} numberOfLines={1}>
            <Text style={{ color: '#7AB8FF' }}>A seguir: </Text>
            {v.next}
          </Text>
        </View>
      ) : null}
    </View>
  );
}
