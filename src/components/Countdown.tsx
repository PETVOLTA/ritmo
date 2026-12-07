// Contagem 3, 2, 1, Já! antes de começar a gravar (bipe/vibração e voz a cada número).
import * as Haptics from 'expo-haptics';
import * as Speech from 'expo-speech';
import { useEffect, useRef, useState } from 'react';
import { Modal, Pressable, Text, View } from 'react-native';
import Animated, { ZoomIn } from 'react-native-reanimated';

import { C } from '@/lib/theme';

const STEPS = ['3', '2', '1', 'JÁ!'];

/** Monte só quando for contar: `{counting && <Countdown … />}`. */
export function Countdown({ subtitle, onDone, onCancel }: { subtitle?: string; onDone: () => void; onCancel: () => void }) {
  const [i, setI] = useState(0);
  const done = useRef(onDone);
  useEffect(() => {
    done.current = onDone;
  }, [onDone]);

  useEffect(() => {
    let step = 0;
    const tick = () => {
      const go = step === STEPS.length - 1;
      void Haptics.impactAsync(go ? Haptics.ImpactFeedbackStyle.Heavy : Haptics.ImpactFeedbackStyle.Medium).catch(() => null);
      Speech.stop();
      Speech.speak(go ? 'Já!' : STEPS[step], { language: 'pt-BR', rate: 1.1 });
    };
    tick();
    const t = setInterval(() => {
      step += 1;
      if (step >= STEPS.length) {
        clearInterval(t);
        done.current();
        return;
      }
      setI(step);
      tick();
    }, 1000);
    return () => clearInterval(t);
  }, []);

  const go = i === STEPS.length - 1;
  return (
    <Modal visible animationType="fade" transparent={false} onRequestClose={onCancel}>
      <View style={{ flex: 1, backgroundColor: C.bg, alignItems: 'center', justifyContent: 'center', gap: 36, padding: 24 }}>
        {subtitle ? <Text style={{ color: C.muted, fontWeight: '800', letterSpacing: 3, fontSize: 14 }}>{subtitle.toUpperCase()}</Text> : null}
        <View
          style={{
            width: 280,
            height: 280,
            borderRadius: 140,
            borderWidth: 6,
            borderColor: C.neon,
            backgroundColor: go ? C.neon : 'transparent',
            alignItems: 'center',
            justifyContent: 'center',
            shadowColor: C.neon,
            shadowOpacity: 0.45,
            shadowRadius: 40,
          }}>
          <Animated.Text key={i} entering={ZoomIn.duration(250)} style={{ color: go ? C.bg : C.neon, fontSize: go ? 92 : 170, fontWeight: '900', letterSpacing: -4 }}>
            {STEPS[i]}
          </Animated.Text>
        </View>
        <View style={{ flexDirection: 'row', gap: 12 }}>
          {STEPS.map((s, k) => (
            <View key={s} style={{ width: 44, height: 6, borderRadius: 3, backgroundColor: k <= i ? C.neon : C.graphite }} />
          ))}
        </View>
        <Pressable onPress={onCancel} style={{ paddingHorizontal: 40, paddingVertical: 16, borderRadius: 99, borderWidth: 2, borderColor: C.graphite }}>
          <Text style={{ color: C.white, fontWeight: '800', fontSize: 17 }}>Cancelar</Text>
        </Pressable>
      </View>
    </Modal>
  );
}
