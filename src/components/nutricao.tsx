import type { ReactNode } from 'react';
import { Linking, Pressable, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { Text } from '@/components/Text';
import { Icon, Row } from '@/components/ui';
import { kcal } from '@/lib/metabolismo';
import { gr, porcentagens, type Macros } from '@/lib/nutricao';
import { C, F, R, S } from '@/lib/theme';

export const COR = { p: C.neon, c: '#5C9DFF', g: C.warn, agua: '#3DD6FF' } as const;
export const MACROS = [
  { k: 'p' as const, nome: 'Proteína', cor: COR.p },
  { k: 'c' as const, nome: 'Carbo', cor: COR.c },
  { k: 'g' as const, nome: 'Gordura', cor: COR.g },
];

/** Aviso fixo de toda tela que mostra ou muda meta. */
export function Aviso({ children }: { children?: ReactNode }) {
  return (
    <View style={{ borderWidth: 1, borderColor: C.graphite, borderRadius: R.md, padding: S.md }}>
      <Text style={{ color: C.muted, fontSize: 13, lineHeight: 19 }}>
        Estimativa. O acompanhamento de um nutricionista ou médico é sempre indicado.{children ? ' ' : ''}
        {children}
      </Text>
    </View>
  );
}

export function Fontes() {
  const link = (t: string, url: string) => (
    <Text style={{ color: C.muted, textDecorationLine: 'underline' }} onPress={() => void Linking.openURL(url)}>
      {t}
    </Text>
  );
  return (
    <Text style={{ color: C.muted, fontSize: 12, lineHeight: 18 }}>
      Alimentos: {link('TACO 4ª edição, NEPA/UNICAMP', 'https://nepa.unicamp.br/publicacoes/tabela-taco-pdf/')}, {link('IBGE, Composição Nutricional dos Alimentos Consumidos no Brasil, 2011', 'https://biblioteca.ibge.gov.br/visualizacao/livros/liv50002.pdf')} e {link('USDA FoodData Central', 'https://fdc.nal.usda.gov/')}. Código de barras:{' '}
      {link('Open Food Facts', 'https://br.openfoodfacts.org/')} (licença ODbL), cadastrado por voluntários; confira com o rótulo.
    </Text>
  );
}

/** Anel com pedaços coloridos (partes de 0 a 1). */
export function Anel({ tamanho, grossura, partes, children, vao = 0 }: { tamanho: number; grossura: number; partes: { v: number; cor: string }[]; children?: ReactNode; vao?: number }) {
  const r = (tamanho - grossura) / 2;
  const volta = 2 * Math.PI * r;
  const comecos = partes.map((_, i) => partes.slice(0, i).reduce((t, p) => t + p.v, 0));
  return (
    <View style={{ width: tamanho, height: tamanho, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={tamanho} height={tamanho} style={{ position: 'absolute', transform: [{ rotate: '-90deg' }] }}>
        <Circle cx={tamanho / 2} cy={tamanho / 2} r={r} stroke={C.graphite} strokeWidth={grossura} fill="none" />
        {partes.map((p, i) => {
          if (p.v <= 0.002) return null;
          return (
            <Circle
              key={i}
              cx={tamanho / 2}
              cy={tamanho / 2}
              r={r}
              stroke={p.cor}
              strokeWidth={grossura}
              strokeLinecap={vao ? 'butt' : 'round'}
              fill="none"
              strokeDasharray={[Math.max(0.1, p.v * volta - vao), volta]}
              strokeDashoffset={-comecos[i] * volta}
            />
          );
        })}
      </Svg>
      {children}
    </View>
  );
}

export function BarraMacros({ m, altura = 8, largura }: { m: Macros; altura?: number; largura?: number }) {
  const q = porcentagens(m);
  return (
    <Row style={{ gap: 2, width: largura, height: altura, borderRadius: altura / 2, overflow: 'hidden' }}>
      {(['c', 'p', 'g'] as const).map((k) => (
        <View key={k} style={{ flex: Math.max(q[k], 0.01), height: altura, backgroundColor: COR[k] }} />
      ))}
    </Row>
  );
}

export const resumoMacros = (m: Macros) => `P ${gr(m.p)} · C ${gr(m.c)} · G ${gr(m.g)}`;

export function LinhaAlimento({ nome, sub, kcalV, onPress, onMais, icone = 'plus', cor = C.neon }: { nome: string; sub: string; kcalV: number; onPress: () => void; onMais?: () => void; icone?: string; cor?: string }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: S.sm, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: C.graphite, opacity: pressed ? 0.6 : 1 })}>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={[F.body, { color: C.white, fontWeight: '700' }]} numberOfLines={2}>
          {nome}
        </Text>
        <Text style={{ color: C.muted, fontSize: 13 }} numberOfLines={1}>
          {sub}
        </Text>
      </View>
      <Text style={{ color: C.white, fontWeight: '700', fontSize: 14 }}>{kcal(kcalV)} kcal</Text>
      {onMais ? (
        <Pressable onPress={onMais} hitSlop={10} accessibilityLabel={icone === 'plus' ? `Adicionar ${nome}` : `Remover ${nome}`} style={{ width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: icone === 'plus' ? C.neonDim : 'transparent' }}>
          <Icon name={icone} size={16} color={cor} />
        </Pressable>
      ) : null}
    </Pressable>
  );
}

export function Opcao({ titulo, sub, direita, unidade, ativo, onPress, desligado }: { titulo: string; sub: string; direita?: ReactNode; unidade?: string; ativo?: boolean; onPress: () => void; desligado?: boolean }) {
  return (
    <Pressable
      disabled={desligado}
      onPress={onPress}
      accessibilityState={{ selected: !!ativo }}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: S.md, padding: S.md, borderRadius: R.md, borderWidth: 1.5, borderColor: ativo ? C.neon : C.card, backgroundColor: ativo ? '#07200C' : C.card, opacity: desligado ? 0.4 : pressed ? 0.8 : 1 })}>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={[F.h2, { color: C.white }]}>{titulo}</Text>
        <Text style={{ color: C.muted, fontSize: 13, lineHeight: 18 }}>{sub}</Text>
      </View>
      {typeof direita === 'string' ? (
        <View style={{ alignItems: 'flex-end' }}>
          <Text style={{ color: ativo ? C.neon : C.white, fontWeight: '800', fontSize: 18 }}>{direita}</Text>
          {unidade ? <Text style={{ color: C.muted, fontSize: 12 }}>{unidade}</Text> : null}
        </View>
      ) : (
        direita
      )}
    </Pressable>
  );
}

export const lerNumero = (s: string): number | null => {
  const n = Number(s.trim().replace(',', '.'));
  return s.trim() !== '' && Number.isFinite(n) && n >= 0 ? n : null;
};
