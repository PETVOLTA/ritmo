// Digitar os valores do rótulo (alimento novo, código não encontrado ou correção).
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, ScrollView, View } from 'react-native';

import { lerNumero } from '@/components/nutricao';
import { Text } from '@/components/Text';
import { Button, Field, Row } from '@/components/ui';
import { gr, por100, porcao, rotuloEstranho, type Refeicao } from '@/lib/nutricao';
import { buscarPorRef, salvarAlimento } from '@/lib/nutricao-db';
import { C, S } from '@/lib/theme';

export default function Novo() {
  const p = useLocalSearchParams<{ ref?: string; codigo?: string; nome?: string; refeicao?: Refeicao; dia?: string }>();
  const [v, setV] = useState(() => {
    const a = p.ref ? buscarPorRef(p.ref) : null;
    const g = a?.porcao || 100;
    const m = a ? porcao(a, g) : null;
    const t = (n?: number) => (n == null ? '' : gr(n).replace('.', ''));
    return { nome: a?.nome ?? p.nome ?? '', marca: a?.marca ?? '', porcao: a ? t(g) : '', kcal: t(m?.kcal), p: t(m?.p), c: t(m?.c), g: t(m?.g) };
  });
  const muda = (k: keyof typeof v) => (x: string) => setV((o) => ({ ...o, [k]: x }));
  const n = { porcao: lerNumero(v.porcao), kcal: lerNumero(v.kcal), p: lerNumero(v.p), c: lerNumero(v.c), g: lerNumero(v.g) };
  const ok = v.nome.trim().length > 1 && !!n.porcao && n.kcal != null;

  const salvar = () => {
    const m = { kcal: n.kcal!, p: n.p ?? 0, c: n.c ?? 0, g: n.g ?? 0 };
    if (m.p + m.c + m.g > n.porcao! * 1.05) {
      Alert.alert('Confira os números', 'A soma de proteína, carboidrato e gordura passou do peso da porção.');
      return;
    }
    const gravar = () => {
      const cod = p.codigo ?? (p.ref?.startsWith('b') ? p.ref.slice(1) : null);
      const a = salvarAlimento({ ref: p.ref, codigo: cod, nome: v.nome.trim(), marca: v.marca.trim() || null, porcao: n.porcao!, fonte: 'Você', ...por100(m, n.porcao!) });
      if (p.ref) router.back();
      else router.replace({ pathname: '/nutricao/alimento', params: { ref: a.ref, refeicao: p.refeicao, dia: p.dia, g: String(n.porcao) } });
    };
    if (rotuloEstranho(m)) Alert.alert('As calorias não batem com os macros', 'Pode ser um número digitado errado. Quer conferir?', [{ text: 'Conferir', style: 'cancel' }, { text: 'Está certo, salvar', onPress: gravar }]);
    else gravar();
  };
  const num = { keyboardType: 'decimal-pad' as const, placeholder: '0' };

  return (
    <ScrollView style={{ flex: 1, backgroundColor: C.bg }} contentContainerStyle={{ padding: S.md, gap: S.md, paddingBottom: 80 }} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
      <Stack.Screen options={{ title: p.ref ? 'Corrigir valores' : 'Digitar alimento' }} />
      <Text style={{ color: C.muted, lineHeight: 20 }}>
        {p.codigo ? 'Esse produto ainda não está na base. ' : ''}Copie os valores da coluna da porção, na tabela nutricional da embalagem. Fica salvo para a próxima vez.
      </Text>
      <Field label="Nome" value={v.nome} onChangeText={muda('nome')} placeholder="Ex.: Pão integral" maxLength={80} />
      <Field label="Marca (opcional)" value={v.marca} onChangeText={muda('marca')} maxLength={40} />
      <Row style={{ gap: 12 }}>
        <View style={{ flex: 1 }}>
          <Field label="Porção (g ou ml)" value={v.porcao} onChangeText={muda('porcao')} {...num} placeholder="Ex.: 30" />
        </View>
        <View style={{ flex: 1 }}>
          <Field label="Calorias (kcal)" value={v.kcal} onChangeText={muda('kcal')} {...num} />
        </View>
      </Row>
      <Row style={{ gap: 12 }}>
        <View style={{ flex: 1 }}>
          <Field label="Proteína" value={v.p} onChangeText={muda('p')} {...num} />
        </View>
        <View style={{ flex: 1 }}>
          <Field label="Carbo" value={v.c} onChangeText={muda('c')} {...num} />
        </View>
        <View style={{ flex: 1 }}>
          <Field label="Gordura" value={v.g} onChangeText={muda('g')} {...num} />
        </View>
      </Row>
      <Button title="Salvar" disabled={!ok} onPress={salvar} />
    </ScrollView>
  );
}
