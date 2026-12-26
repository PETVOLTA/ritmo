// Digitar os valores do rótulo (alimento novo, código não encontrado ou correção).
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, ScrollView, View } from 'react-native';

import { lerNumero } from '@/components/nutricao';
import { Text } from '@/components/Text';
import { Button, Chip, Field, Row } from '@/components/ui';
import { kcal } from '@/lib/metabolismo';
import { gr, kcalDosMacros, por100, porcao, rotuloEstranho, type Refeicao } from '@/lib/nutricao';
import { buscarPorRef, salvarAlimento } from '@/lib/nutricao-db';
import { C, S } from '@/lib/theme';

export default function Novo() {
  const p = useLocalSearchParams<{ ref?: string; codigo?: string; nome?: string; refeicao?: Refeicao; dia?: string }>();
  const [v, setV] = useState(() => {
    const a = p.ref ? buscarPorRef(p.ref) : null;
    const g = a?.porcao || 100;
    const m = a ? porcao(a, g) : null;
    const t = (n?: number) => (n == null ? '' : gr(n).replace('.', ''));
    const medida = a?.medidas?.[0]?.nome;
    return {
      nome: a?.nome ?? p.nome ?? '',
      marca: a?.marca ?? '',
      porcao: a ? t(g) : '',
      medida: medida && medida !== 'porção' ? medida : '',
      un: a?.unidade ?? ('g' as 'g' | 'ml'),
      kcal: t(m?.kcal), // vazio = calculada pelos macros
      p: t(m?.p),
      c: t(m?.c),
      g: t(m?.g),
    };
  });
  const muda = (k: keyof typeof v) => (x: string) => setV((o) => ({ ...o, [k]: x }));
  const n = { porcao: lerNumero(v.porcao), kcal: lerNumero(v.kcal), p: lerNumero(v.p), c: lerNumero(v.c), g: lerNumero(v.g) };
  const temMacro = n.p != null || n.c != null || n.g != null;
  const macros = { p: n.p ?? 0, c: n.c ?? 0, g: n.g ?? 0 };
  const conta = kcalDosMacros(macros);
  const cal = n.kcal ?? (temMacro ? conta : null);
  const ok = v.nome.trim().length > 1 && !!n.porcao && cal != null;

  const salvar = () => {
    const m = { kcal: cal!, ...macros };
    if (m.p + m.c + m.g > n.porcao! * 1.05) {
      Alert.alert('Confira os números', 'A soma de proteína, carboidrato e gordura passou do peso da porção.');
      return;
    }
    const gravar = () => {
      const cod = p.codigo ?? (p.ref?.startsWith('b') ? p.ref.slice(1) : null);
      const medida = v.medida.trim().toLowerCase();
      const a = salvarAlimento({
        ref: p.ref,
        codigo: cod,
        nome: v.nome.trim(),
        marca: v.marca.trim() || null,
        porcao: n.porcao!,
        medida: medida && medida !== 'g' && medida !== 'ml' ? medida : null,
        unidade: v.un,
        fonte: 'Você',
        ...por100(m, n.porcao!),
      });
      if (p.ref) router.back();
      else router.replace({ pathname: '/nutricao/alimento', params: { ref: a.ref, refeicao: p.refeicao, dia: p.dia } });
    };
    if (temMacro && rotuloEstranho(m)) Alert.alert('As calorias não batem com os macros', `Pelos macros daria ${kcal(conta)} kcal. Quer conferir?`, [{ text: 'Conferir', style: 'cancel' }, { text: 'Está certo, salvar', onPress: gravar }]);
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
      <Row style={{ gap: 12, alignItems: 'flex-end' }}>
        <View style={{ flex: 1 }}>
          <Field label="Porção" value={v.porcao} onChangeText={muda('porcao')} {...num} placeholder={v.un === 'ml' ? 'Ex.: 200' : 'Ex.: 30'} />
        </View>
        <Row style={{ gap: 6, height: 52 }}>
          <Chip label="g" active={v.un === 'g'} onPress={() => setV((o) => ({ ...o, un: 'g' }))} />
          <Chip label="ml" active={v.un === 'ml'} onPress={() => setV((o) => ({ ...o, un: 'ml' }))} />
        </Row>
      </Row>
      <Field label="Essa porção é 1… (opcional)" value={v.medida} onChangeText={muda('medida')} placeholder="Ex.: fatia, copo, unidade, scoop" maxLength={24} autoCapitalize="none" />
      <Row style={{ gap: 12 }}>
        <View style={{ flex: 1 }}>
          <Field label="Proteína (g)" value={v.p} onChangeText={muda('p')} {...num} />
        </View>
        <View style={{ flex: 1 }}>
          <Field label="Carbo (g)" value={v.c} onChangeText={muda('c')} {...num} />
        </View>
        <View style={{ flex: 1 }}>
          <Field label="Gordura (g)" value={v.g} onChangeText={muda('g')} {...num} />
        </View>
      </Row>
      <View style={{ gap: 6 }}>
        <Field label="Calorias (kcal)" value={v.kcal} onChangeText={muda('kcal')} keyboardType="decimal-pad" placeholder={temMacro ? String(conta) : '0'} placeholderTextColor={temMacro ? C.neon : C.gray} />
        {temMacro ? (
          v.kcal.trim() === '' ? (
            <Text style={{ color: C.muted, fontSize: 13 }}>Calculada pelos macros. Se o rótulo mostrar outro número, digite por cima.</Text>
          ) : Math.abs(conta - (n.kcal ?? 0)) >= 1 ? (
            <Text style={{ color: C.neon, fontSize: 13, fontWeight: '700', paddingVertical: 4 }} onPress={() => muda('kcal')('')}>
              Pelos macros dá {kcal(conta)} kcal · usar
            </Text>
          ) : null
        ) : (
          <Text style={{ color: C.muted, fontSize: 13 }}>Preencha os macros que o app calcula sozinho.</Text>
        )}
      </View>
      <Button title="Salvar" disabled={!ok} onPress={salvar} />
    </ScrollView>
  );
}
