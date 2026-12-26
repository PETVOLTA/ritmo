// <Text> e <TextInput> do app: iguais aos do React Native, só que já na fonte do FLOWRITMO.
// Sempre importe daqui (e não de 'react-native').
import { createContext, useContext, type ComponentProps } from 'react';
import { StyleSheet, Text as RNText, TextInput as RNTextInput } from 'react-native';
import Animated from 'react-native-reanimated';

import { familia } from '@/lib/font-map';

/** Texto dentro de texto herda a fonte de quem está em volta. */
const Dentro = createContext<'nao' | 'app' | 'propria'>('nao');

type Estilo = { fontFamily?: string; fontWeight?: string | number } | undefined;

function useFonte(style: unknown) {
  const fora = useContext(Dentro);
  const s = StyleSheet.flatten(style as never) as Estilo;
  if (s?.fontFamily) return { style: s, dentro: 'propria' as const };
  if (fora === 'propria' || (fora === 'app' && s?.fontWeight == null)) return { style: s, dentro: fora };
  return { style: { ...s, fontWeight: 'normal' as const, fontFamily: familia(s?.fontWeight) }, dentro: 'app' as const };
}

export function Text({ style, children, ...props }: ComponentProps<typeof RNText>) {
  const f = useFonte(style);
  return (
    <RNText {...props} style={f.style as never}>
      <Dentro.Provider value={f.dentro}>{children}</Dentro.Provider>
    </RNText>
  );
}

export function AnimatedText({ style, ...props }: ComponentProps<typeof Animated.Text>) {
  const f = useFonte(style);
  return <Animated.Text {...props} style={f.style as never} />;
}

export function TextInput({ style, ...props }: ComponentProps<typeof RNTextInput>) {
  const f = useFonte(style);
  return <RNTextInput {...props} style={f.style as never} />;
}
