import { Image } from 'expo-image';
import { View } from 'react-native';

import { Text } from '@/components/Text';
import { C } from '@/lib/theme';

export const BRAND_FONT = 'RussoOne_400Regular';

/** "FLOWRITMO" no estilo da marca: FLOW branco + RITMO verde, em itálico. */
export function Wordmark({ size = 28, dark = false }: { size?: number; dark?: boolean }) {
  return (
    <Text style={{ fontFamily: BRAND_FONT, fontSize: size, color: dark ? C.bg : C.white, fontStyle: 'italic', letterSpacing: -0.5 }}>
      FLOW<Text style={{ color: dark ? '#00B020' : C.neon }}>RITMO</Text>
    </Text>
  );
}

/** Lobo da FLOW + nome. */
export function Logo({ size = 28 }: { size?: number }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: size * 0.3 }}>
      <Image source={require('../../assets/images/wolf-small.png')} style={{ width: size * 1.35, height: size * 1.3 }} contentFit="contain" />
      <Wordmark size={size} />
    </View>
  );
}
