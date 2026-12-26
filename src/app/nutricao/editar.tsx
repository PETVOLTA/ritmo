// "Do meu jeito": a pessoa (ou o nutricionista) define calorias e macros em %, gramas ou g por kg.
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Aviso, BarraMacros, COR, lerNumero } from '@/components/nutricao';
import { Text, TextInput } from '@/components/Text';
import { Button, Card, Icon, Row } from '@/components/ui';
import { kcal } from '@/lib/metabolismo';
import { calcularMeta, gr, metaDoDia, pisoKcal, porcentagens, type Macros } from '@/lib/nutricao';
import { getCorpo, getNutri, saveNutri } from '@/lib/nutricao-db';
import { C, F, R, S } from '@/lib/theme';
import { useData } from '@/lib/useData';

type Modo = 'pct' | 'g' | 'gkg';
type K = 'c' | 'p' | 'g';
const LINHAS: { k: K; nome: string; por: number }[] = [
  { k: 'c', nome: 'Carbo', por: 4 },
  { k: 'p', nome: 'Proteína', por: 4 },
  { k: 'g', nome: 'Gordura', por: 9 },
];
const TETO = 6000;

export default function Editar() {
  const insets = useSafeAreaInsets();
  const d = useData(() => ({ cfg: getNutri(), corpo: getCorpo() }));
  const inicio = metaDoDia(d.corpo, d.cfg) ?? calcularMeta(d.corpo, { ...d.cfg, objetivo: 'manter' });
  const piso = pisoKcal(d.corpo, d.cfg.nivel);
  const peso = d.corpo.peso || 70;
  const [modo, setModo] = useState<Modo>('pct');
  const [alvo, setAlvo] = useState(String(inicio?.kcal ?? 2000));
  const [pct, setPct] = useState(() => (inicio ? porcentagens(inicio) : { c: 50, p: 25, g: 25 }));
  const [gramas, setGramas] = useState<Record<K, number>>(() => ({ c: inicio?.c ?? 250, p: inicio?.p ?? 125, g: inicio?.g ?? 55 }));

  // no modo % as calorias mandam; em gramas e g/kg, as calorias são a soma dos macros
  const alvoN = Math.round(lerNumero(alvo) ?? 0);
  const m: Macros =
    modo === 'pct'
      ? { kcal: alvoN, c: Math.round((alvoN * pct.c) / 400), p: Math.round((alvoN * pct.p) / 400), g: Math.round((alvoN * pct.g) / 900) }
      : { kcal: Math.round(gramas.c * 4 + gramas.p * 4 + gramas.g * 9), ...gramas };
  const soma = pct.c + pct.p + pct.g;
  const baixo = m.kcal < piso;
  const ok = !baixo && m.kcal <= TETO && (modo !== 'pct' || soma === 100);

  const trocar = (novo: Modo) => {
    if (novo === modo) return;
    if (modo === 'pct') setGramas({ c: m.c, p: m.p, g: m.g });
    else if (novo === 'pct') {
      setPct(porcentagens(m));
      setAlvo(String(m.kcal));
    }
    setModo(novo);
  };
  const mexer = (k: K, s: 1 | -1) => {
    void Haptics.selectionAsync();
    if (modo === 'pct') setPct((o) => ({ ...o, [k]: Math.max(5, Math.min(75, s > 0 ? Math.floor(o[k] / 5) * 5 + 5 : Math.ceil(o[k] / 5) * 5 - 5)) }));
    else setGramas((o) => ({ ...o, [k]: Math.max(10, Math.min(900, modo === 'g' ? o[k] + s * 5 : Math.round((Math.round((o[k] / peso) * 10) / 10 + s * 0.1) * peso))) }));
  };
  const salvar = () => {
    const gravar = () => {
      saveNutri({ pronto: true, manual: m, objetivo: d.cfg.objetivo === 'livre' ? 'manter' : d.cfg.objetivo });
      if (d.cfg.pronto) router.back();
      else router.dismissAll();
    };
    const gkg = m.p / peso;
    if (gkg > 3) Alert.alert('Proteína bem alta', `São ${gr(gkg)} g por quilo. Para quem treina, até 2 g costuma bastar. Só use se um profissional passou.`, [{ text: 'Rever', style: 'cancel' }, { text: 'Usar assim', onPress: gravar }]);
    else gravar();
  };
  const valor = (k: K) => (modo === 'pct' ? `${pct[k]}%` : modo === 'g' ? `${m[k]} g` : (m[k] / peso).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }));
  const sub = (k: K) => {
    const kg = `${(m[k] / peso).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} g por kg`;
    return modo === 'pct' ? `${m[k]} g · ${kg}` : modo === 'g' ? kg : `${m[k]} g`;
  };

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <ScrollView contentContainerStyle={{ padding: S.md, gap: S.md }} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
        <Row style={{ backgroundColor: C.card, borderRadius: R.md, padding: 4 }}>
          {(
            [
              ['pct', '%'],
              ['g', 'Gramas'],
              ['gkg', 'g por kg'],
            ] as const
          ).map(([k, t]) => (
            <Pressable key={k} onPress={() => trocar(k)} accessibilityState={{ selected: modo === k }} style={{ flex: 1, height: 42, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: modo === k ? C.graphite : 'transparent' }}>
              <Text style={{ color: modo === k ? C.white : C.muted, fontWeight: '700', fontSize: 14 }}>{t}</Text>
            </Pressable>
          ))}
        </Row>
        <Card style={{ gap: 0 }}>
          <Row style={{ justifyContent: 'space-between', paddingVertical: 10 }}>
            <Text style={[F.h2, { color: C.white }]}>Calorias</Text>
            <Row style={{ alignItems: 'baseline', gap: 6 }}>
              {modo === 'pct' ? (
                <TextInput
                  value={alvo}
                  onChangeText={(t) => setAlvo(t.replace(/\D/g, '').slice(0, 4))}
                  keyboardType="number-pad"
                  keyboardAppearance="dark"
                  selectTextOnFocus
                  accessibilityLabel="Calorias por dia"
                  style={{ color: baixo ? C.warn : C.white, fontSize: 24, fontWeight: '800', minWidth: 70, textAlign: 'right', padding: 6, borderBottomWidth: 1, borderBottomColor: C.gray }}
                />
              ) : (
                <Text style={{ color: baixo ? C.warn : C.white, fontSize: 24, fontWeight: '800' }}>{kcal(m.kcal)}</Text>
              )}
              <Text style={{ color: C.muted, fontSize: 13 }}>kcal</Text>
            </Row>
          </Row>
          {LINHAS.map(({ k, nome }) => (
            <Row key={k} style={{ gap: 10, paddingVertical: 12, borderTopWidth: 1, borderTopColor: C.graphite }}>
              <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: COR[k] }} />
              <View style={{ flex: 1 }}>
                <Text style={[F.h2, { color: C.white }]}>{nome}</Text>
                <Text style={{ color: C.muted, fontSize: 12 }}>{sub(k)}</Text>
              </View>
              <Pressable onPress={() => mexer(k, -1)} hitSlop={8} accessibilityLabel={`Menos ${nome}`} style={{ padding: 10 }}>
                <Icon name="minus" size={18} color={C.neon} />
              </Pressable>
              <Text style={{ color: C.white, fontSize: 19, fontWeight: '800', minWidth: 66, textAlign: 'center' }}>{valor(k)}</Text>
              <Pressable onPress={() => mexer(k, 1)} hitSlop={8} accessibilityLabel={`Mais ${nome}`} style={{ padding: 10 }}>
                <Icon name="plus" size={18} color={C.neon} />
              </Pressable>
            </Row>
          ))}
        </Card>
        <BarraMacros m={m} altura={12} />
        {modo === 'pct' ? (
          <Row style={{ justifyContent: 'space-between' }}>
            <Text style={{ color: C.white, fontWeight: '700' }}>Soma</Text>
            <Text style={{ color: soma === 100 ? C.neon : C.warn, fontWeight: '800' }}>
              {soma}% · {soma === 100 ? 'tudo certo' : soma < 100 ? `faltam ${100 - soma}%` : `passou ${soma - 100}%`}
            </Text>
          </Row>
        ) : null}
        <View style={{ backgroundColor: 'rgba(255,176,32,0.14)', borderRadius: R.md, padding: S.md }}>
          <Text style={{ color: C.warn, lineHeight: 20, fontSize: 14 }}>Mínimo de {kcal(piso)} kcal, perto do que seu corpo gasta parado. Abaixo disso, só com acompanhamento de um profissional.</Text>
        </View>
        <Aviso />
      </ScrollView>
      <View style={{ padding: S.md, paddingBottom: Math.max(insets.bottom, S.md) }}>
        <Button title="Salvar" disabled={!ok} onPress={salvar} />
      </View>
    </View>
  );
}
