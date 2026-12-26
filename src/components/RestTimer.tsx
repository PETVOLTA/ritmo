// Botão DESCANSO para treino de academia/funcional: conta as séries e faz a contagem regressiva do descanso,
// com vibração e voz ("faltam 10 segundos", "bora, próxima série"). A tela fica acesa durante o descanso.
import * as Haptics from 'expo-haptics';
import { useKeepAwake } from 'expo-keep-awake';
import { useEffect, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';

import { Text } from '@/components/Text';
import { Icon } from '@/components/ui';
import { kvGet, kvSet } from '@/lib/db';
import { C } from '@/lib/theme';
import { say } from '@/lib/voice';

const OPCOES = [30, 45, 60, 90, 120, 180];
const GOLD = '#FFC24D';
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.max(0, Math.floor(s % 60))).padStart(2, '0')}`;

function KeepAwake() {
  useKeepAwake();
  return null;
}

export function RestTimer() {
  const [secs, setSecs] = useState<number>(() => kvGet<number>('restSecs', 90));
  const [fim, setFim] = useState<number | null>(null); // horário (ms) em que o descanso acaba
  const [agora, setAgora] = useState(() => Date.now());
  const [series, setSeries] = useState(0);
  const avisou10 = useRef(false);

  const left = fim ? Math.max(0, (fim - agora) / 1000) : 0;

  // o relógio do descanso: atualiza a tela e dispara o aviso de 10 s e o fim
  useEffect(() => {
    if (!fim) return;
    const id = setInterval(() => {
      const now = Date.now();
      setAgora(now);
      const rest = (fim - now) / 1000;
      if (rest <= 10.2 && rest > 9 && !avisou10.current && secs > 20) {
        avisou10.current = true;
        void say('Faltam 10 segundos.', 1.02);
      }
      if (rest <= 0) {
        clearInterval(id);
        setFim(null);
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => null);
        void say(`Descanso acabou. Bora, série ${series + 1}!`, 1.02);
      }
    }, 250);
    return () => clearInterval(id);
  }, [fim, secs, series]);

  const escolher = (s: number) => {
    setSecs(s);
    kvSet('restSecs', s);
  };

  const descansar = () => {
    avisou10.current = false;
    setSeries((n) => n + 1);
    setAgora(Date.now());
    setFim(Date.now() + secs * 1000);
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => null);
  };

  if (fim) {
    const frac = secs > 0 ? left / secs : 0;
    return (
      <View style={{ backgroundColor: '#2A2108', borderRadius: 22, padding: 16, gap: 12, borderWidth: 1, borderColor: GOLD }}>
        <KeepAwake />
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text style={{ color: GOLD, fontWeight: '900', letterSpacing: 1.5 }}>DESCANSO</Text>
          <Text style={{ color: C.white, fontWeight: '800' }}>{series} {series === 1 ? 'série feita' : 'séries feitas'}</Text>
        </View>
        <Text style={{ color: C.white, fontSize: 72, fontWeight: '900', textAlign: 'center', fontVariant: ['tabular-nums'], letterSpacing: -2 }}>{mmss(Math.ceil(left))}</Text>
        <View style={{ height: 8, borderRadius: 4, backgroundColor: C.graphite, overflow: 'hidden' }}>
          <View style={{ width: `${Math.round(frac * 100)}%`, height: '100%', backgroundColor: GOLD }} />
        </View>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Pressable onPress={() => setFim((f) => (f ? f + 15000 : f))} style={{ flex: 1, borderRadius: 14, paddingVertical: 14, alignItems: 'center', borderWidth: 1, borderColor: GOLD }}>
            <Text style={{ color: GOLD, fontWeight: '900', fontSize: 17 }}>+15 s</Text>
          </Pressable>
          <Pressable onPress={() => setFim(Date.now())} style={{ flex: 1, borderRadius: 14, paddingVertical: 14, alignItems: 'center', backgroundColor: GOLD }}>
            <Text style={{ color: C.bg, fontWeight: '900', fontSize: 17 }}>Pular</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  return (
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, justifyContent: 'center' }}>
        {OPCOES.map((s) => (
          <Pressable
            key={s}
            onPress={() => escolher(s)}
            style={{ paddingHorizontal: 12, paddingVertical: 7, borderRadius: 99, backgroundColor: secs === s ? GOLD : C.graphite }}>
            <Text style={{ color: secs === s ? C.bg : C.white, fontWeight: '800' }}>{s < 60 ? `${s} s` : mmss(s)}</Text>
          </Pressable>
        ))}
      </View>
      <Pressable
        onPress={descansar}
        accessibilityLabel="Começar descanso"
        style={{ backgroundColor: GOLD, borderRadius: 18, paddingVertical: 20, alignItems: 'center', flexDirection: 'row', justifyContent: 'center', gap: 10 }}>
        <Icon name="timer" size={24} color={C.bg} />
        <Text style={{ color: C.bg, fontSize: 22, fontWeight: '900', letterSpacing: 0.5 }}>DESCANSO · {mmss(secs)}</Text>
      </Pressable>
      <Text style={{ color: C.muted, textAlign: 'center', fontSize: 13 }}>
        {series ? `${series} ${series === 1 ? 'série feita' : 'séries feitas'} · ` : ''}Toque ao terminar cada série
      </Text>
    </View>
  );
}
