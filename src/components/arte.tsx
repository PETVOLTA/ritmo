// Tela onde as artes de compartilhar são desenhadas. O app desenhava com 300 pontos e esticava para 1080 px (borrava).
// Agora desenha direto no tamanho final e só a PRÉVIA é encolhida: a imagem sai nítida em qualquer iPhone.
// Dentro da arte, use View/Text/Image/Svg daqui: eles multiplicam as medidas pela escala da tela.
import { Image as ExpoImage, type ImageProps } from 'expo-image';
import { createContext, useContext, type ComponentProps, type ComponentRef, type ReactNode, type RefObject } from 'react';
import { PixelRatio, StyleSheet, View as RNView, type LayoutChangeEvent } from 'react-native';
import RNSvg from 'react-native-svg';
import { captureRef } from 'react-native-view-shot';

import { Text as AppText } from '@/components/Text';
import { escalar } from '@/lib/escala';

const Escala = createContext(1);
const LARGURA_PX = 1080;

export function View({ style, onLayout, ...p }: ComponentProps<typeof RNView>) {
  const k = useContext(Escala);
  const medir = onLayout
    ? (e: LayoutChangeEvent) => {
        const { x, y, width, height } = e.nativeEvent.layout;
        onLayout({ ...e, nativeEvent: { ...e.nativeEvent, layout: { x: x / k, y: y / k, width: width / k, height: height / k } } } as LayoutChangeEvent);
      }
    : undefined;
  return <RNView {...p} onLayout={medir} style={escalar(StyleSheet.flatten(style), k)} />;
}

export function Text({ style, ...p }: ComponentProps<typeof AppText>) {
  const k = useContext(Escala);
  return <AppText {...p} style={escalar(StyleSheet.flatten(style), k)} />;
}

export function Image({ style, ...p }: ImageProps) {
  const k = useContext(Escala);
  return <ExpoImage {...p} style={escalar(StyleSheet.flatten(style), k)} />;
}

/** Desenho vetorial: o conteúdo continua nas medidas originais e o viewBox amplia sem perder nada. */
export function Svg({ width, height, style, ...p }: Omit<ComponentProps<typeof RNSvg>, 'width' | 'height'> & { width: number; height: number }) {
  const k = useContext(Escala);
  return <RNSvg {...p} width={width * k} height={height * k} viewBox={`0 0 ${width} ${height}`} style={escalar(StyleSheet.flatten(style), k)} />;
}

/** Muda a escala só de um pedaço (ex.: modelos desenhados em 360 de largura dentro da arte de 300). */
export function Zoom({ por, children }: { por: number; children: ReactNode }) {
  return <Escala.Provider value={useContext(Escala) * por}>{children}</Escala.Provider>;
}

export type ArteRef = RefObject<ComponentRef<typeof RNView> | null>;

/** A arte (largura w, altura h) com a prévia no tamanho pedido. `atras` aparece só na prévia, nunca na imagem. */
export function Arte({ arteRef, w, h, fundo, atras, children }: { arteRef: ArteRef; w: number; h: number; fundo: string; atras?: ReactNode; children: ReactNode }) {
  const k = LARGURA_PX / PixelRatio.get() / w;
  return (
    <RNView style={{ width: w, height: h, borderRadius: 12, overflow: 'hidden' }}>
      {atras ? <RNView style={StyleSheet.absoluteFill}>{atras}</RNView> : null}
      <RNView style={{ position: 'absolute', left: 0, top: 0, width: w * k, height: h * k, transformOrigin: 'top left', transform: [{ scale: 1 / k }] }}>
        <RNView ref={arteRef} collapsable={false} style={{ width: w * k, height: h * k, backgroundColor: fundo }}>
          <Escala.Provider value={k}>{children}</Escala.Provider>
        </RNView>
      </RNView>
    </RNView>
  );
}

/** Gera o arquivo no tamanho em que a arte foi desenhada (1080 px de largura), sem esticar. */
export function gerarImagem(ref: ArteRef, transparente: boolean): Promise<string> {
  return captureRef(ref, { format: transparente ? 'png' : 'jpg', quality: 0.95, result: 'tmpfile' });
}
