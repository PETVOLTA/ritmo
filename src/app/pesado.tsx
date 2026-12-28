// SÓ NO RAMO "telas": reproduz a versão pesada do cronômetro (10 desenhos por segundo, texto que se ajusta sozinho).
import { Stack } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { Text } from '@/components/Text';
import { mmss } from '@/lib/cross';
export default function Pesado() {
  const [t, setT] = useState(0);
  useEffect(() => { const i = setInterval(() => setT(Date.now()), 100); return () => clearInterval(i); }, []);
  return (
    <View style={{ flex: 1, backgroundColor: '#200', paddingTop: 80 }}>
      <Stack.Screen options={{ title: 'Pesado' }} />
      <Text numberOfLines={1} adjustsFontSizeToFit style={{ fontFamily: 'BarlowCondensed_900Black_Italic', color: '#fff', fontSize: 128, lineHeight: 133.12, textAlign: 'center', fontVariant: ['tabular-nums'], paddingHorizontal: 10 }}>{mmss(2892 + (t % 60000) / 1000)}</Text>
    </View>
  );
}
