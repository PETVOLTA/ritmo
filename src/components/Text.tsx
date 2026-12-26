// <Text> e <TextInput> do app: iguais aos do React Native, só que já na fonte do FLOWRITMO.
// Sempre importe daqui (e não de 'react-native').
import { createContext, useContext, type ComponentProps } from 'react';
import { StyleSheet, Text as RNText, TextInput as RNTextInput } from 'react-native';
import Animated from 'react-native-reanimated';

import { ESCALA, familia } from '@/lib/font-map';

/** Texto dentro de texto herda a fonte de quem está em volta. */
const Dentro = createContext<'nao' | 'app' | 'propria'>('nao');

type Estilo = { fontFamily?: string; fontWeight?: string | number; fontSize?: number } | undefined;

function useFonte(style: unknown) {
  const fora = useContext(Dentro);
  const s = StyleSheet.flatten(style as never) as Estilo;
  if (s?.fontFamily) return { style: s, dentro: 'propria' as const };
  if (fora === 'propria') return { style: s, dentro: fora };
  const dentro = 'app' as const;
  // texto solto sem tamanho usa o padrão do iPhone (14); dentro de outro texto, herda
  const tam = s?.fontSize ? { fontSize: s.fontSize * ESCALA } : fora === 'nao' ? { fontSize: 14 * ESCALA } : null;
  if (fora === 'app' && s?.fontWeight == null) return { style: tam ? { ...s, ...tam } : s, dentro };
  return { style: { ...s, ...tam, fontWeight: 'normal' as const, fontFamily: familia(s?.fontWeight) }, dentro };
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
