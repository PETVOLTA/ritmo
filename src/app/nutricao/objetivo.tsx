import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Aviso, Opcao } from '@/components/nutricao';
import { Text } from '@/components/Text';
import { Button, Card, Icon, Row } from '@/components/ui';
import { kcal } from '@/lib/metabolismo';
import { bloqueio, calcularMeta, OBJETIVOS, type Objetivo } from '@/lib/nutricao';
import { getCorpo, getNutri, saveNutri } from '@/lib/nutricao-db';
import { C, F, S } from '@/lib/theme';
import { useData } from '@/lib/useData';

export default function ObjetivoTela() {
  const insets = useSafeAreaInsets();
  const d = useData(() => ({ cfg: getNutri(), corpo: getCorpo() }));
  const falta = bloqueio(d.corpo, 'manter');
  const [escolha, setEscolha] = useState<Objetivo | null>(d.cfg.pronto ? d.cfg.objetivo : null);
  const obj = falta ? 'livre' : escolha;
  const base = calcularMeta(d.corpo, { ...d.cfg, objetivo: 'manter', ajuste: null });
  const magro = bloqueio(d.corpo, 'emagrecer') === 'magro';
  const fechar = () => (d.cfg.pronto ? router.back() : router.dismissAll());
  const salvar = () => {
    if (!obj) return;
    // mudou o objetivo: volta para o ajuste recomendado dele
    saveNutri({ pronto: true, objetivo: obj, ajuste: null, manual: null });
    fechar();
  };
  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <ScrollView contentContainerStyle={{ padding: S.md, gap: 12 }}>
        <Text style={[F.title, { color: C.white, fontSize: 26 }]}>Qual é o seu objetivo?</Text>
        <Text style={{ color: C.muted }}>O app calcula a meta com os dados do seu perfil. Dá para mudar tudo depois.</Text>
        {base ? (
          <Pressable onPress={() => router.push('/metabolismo')}>
            <Card>
              <Row style={{ justifyContent: 'space-between' }}>
                <View style={{ gap: 2 }}>
                  <Text style={{ color: C.muted, fontSize: 13 }}>Seu metabolismo basal (TMB)</Text>
                  <Text style={{ color: C.white, fontSize: 20, fontWeight: '800' }}>{kcal(base.tmb)} kcal</Text>
                </View>
                <Text style={{ color: C.neon, fontWeight: '700' }}>Atualizar</Text>
              </Row>
            </Card>
          </Pressable>
        ) : null}
        {falta === 'dados' ? (
          <Card style={{ gap: 12 }}>
            <Text style={{ color: C.white, lineHeight: 21 }}>Para calcular sua meta faltam dados: sexo, peso, altura e idade.</Text>
            <Button title="Completar meus dados" variant="secondary" onPress={() => router.push('/metabolismo')} />
          </Card>
        ) : null}
        {falta === 'menor' ? (
          <Card>
            <Text style={{ color: C.white, lineHeight: 21 }}>Antes dos 18 anos o corpo ainda está crescendo, então o app não sugere meta de calorias. Você pode registrar o que come e mostrar para um nutricionista ou médico.</Text>
          </Card>
        ) : null}
        {(Object.keys(OBJETIVOS) as Objetivo[])
          .filter((o) => !falta || o === 'livre')
          .map((o) => {
            const m = calcularMeta(d.corpo, { ...d.cfg, objetivo: o, ajuste: null });
            const bloq = o === 'emagrecer' && magro;
            return (
              <Opcao
                key={o}
                titulo={OBJETIVOS[o].titulo}
                sub={bloq ? 'Seu peso já está abaixo do indicado para a sua altura. Converse com um profissional.' : OBJETIVOS[o].dica}
                ativo={obj === o}
                desligado={bloq}
                direita={m ? kcal(m.kcal) : undefined}
                unidade="kcal"
                onPress={() => setEscolha(o)}
              />
            );
          })}
        {!falta ? (
          <Opcao titulo="Definir eu mesmo" sub="Ou os números que o nutricionista passou" ativo={false} direita={<Icon name="chevron.right" size={14} color={C.muted} />} onPress={() => (d.cfg.pronto ? router.replace('/nutricao/editar') : router.push('/nutricao/editar'))} />
        ) : null}
        <Aviso>{d.corpo.sexo === 'F' && !falta ? 'Se você está grávida ou amamentando, não use essas metas sem orientação.' : null}</Aviso>
      </ScrollView>
      <View style={{ padding: S.md, paddingBottom: Math.max(insets.bottom, S.md) }}>
        <Button title={obj === 'livre' ? 'Só registrar' : 'Usar esta meta'} disabled={!obj} onPress={salvar} />
      </View>
    </View>
  );
}
