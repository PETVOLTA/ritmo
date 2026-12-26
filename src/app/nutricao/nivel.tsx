import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Aviso, Opcao } from '@/components/nutricao';
import { Text } from '@/components/Text';
import { Button } from '@/components/ui';
import { kcal, ndc, NIVEIS, tmb } from '@/lib/metabolismo';
import { bloqueio } from '@/lib/nutricao';
import { getCorpo, getNutri, saveNutri, sugestaoNivel } from '@/lib/nutricao-db';
import { C, F, R, S } from '@/lib/theme';
import { useData } from '@/lib/useData';

export default function Nivel() {
  const insets = useSafeAreaInsets();
  const d = useData(() => ({ cfg: getNutri(), corpo: getCorpo(), sug: sugestaoNivel() }));
  const [nivel, setNivel] = useState(d.cfg.nivel);
  const dados = !bloqueio(d.corpo, 'manter');
  const base = dados ? tmb(d.corpo.sexo!, d.corpo.peso, d.corpo.altura!, d.corpo.idade!) : 0;
  const sug = d.sug ? NIVEIS.find((n) => n.key === d.sug!.nivel)! : null;
  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <ScrollView contentContainerStyle={{ padding: S.md, gap: 12 }}>
        <Text style={[F.title, { color: C.white, fontSize: 26 }]}>Quanto você treina?</Text>
        <Text style={{ color: C.muted }}>Isso define quanto seu corpo gasta no dia.</Text>
        {d.sug && sug ? (
          <View style={{ backgroundColor: '#0E1B30', borderRadius: R.md, padding: S.md, gap: 4 }}>
            <Text style={{ color: '#5C9DFF', fontWeight: '700' }}>O app já sabe</Text>
            <Text style={{ color: C.white, lineHeight: 20 }}>
              Nas últimas semanas você treinou cerca de {d.sug.porSemana} {d.sug.porSemana === 1 ? 'vez' : 'vezes'} por semana. O mais parecido é “{sug.titulo}”.
            </Text>
          </View>
        ) : null}
        {NIVEIS.map((n) => (
          <Opcao key={n.key} titulo={n.titulo} sub={n.exemplo} ativo={nivel === n.key} direita={dados ? kcal(Math.round(ndc(base, n.key) / 10) * 10) : undefined} unidade="kcal" onPress={() => setNivel(n.key)} />
        ))}
        <Aviso />
      </ScrollView>
      <View style={{ padding: S.md, paddingBottom: Math.max(insets.bottom, S.md) }}>
        <Button
          title={d.cfg.pronto ? 'Salvar' : 'Continuar'}
          onPress={() => {
            saveNutri({ nivel });
            if (d.cfg.pronto) router.back();
            else router.replace('/nutricao/objetivo');
          }}
        />
      </View>
    </View>
  );
}
