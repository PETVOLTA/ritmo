import { useEffect, useMemo } from 'react';
import { ActionSheetIOS, Pressable, View } from 'react-native';

import { Text } from '@/components/Text';
import { Card, Row } from '@/components/ui';
import { TIPOS, type TipoCorrida } from '@/lib/tipo-corrida';
import { analiseDe, deixarOApp, escolherTipo, guardarTipo } from '@/lib/tipo-db';
import { C } from '@/lib/theme';
import type { Activity } from '@/lib/types';

export function SeloTipo({ tipo }: { tipo: TipoCorrida }) {
  const t = TIPOS[tipo];
  return (
    <View style={{ borderWidth: 1.5, borderColor: t.cor, borderRadius: 99, paddingHorizontal: 11, paddingVertical: 5 }}>
      <Text style={{ color: t.cor, fontWeight: '800', fontSize: 13 }}>{t.curto}</Text>
    </View>
  );
}

const CHAVES = Object.keys(TIPOS) as TipoCorrida[];
function mudar(a: Activity) {
  const opcoes = ['Cancelar', ...CHAVES.map((k) => TIPOS[k].nome), ...(a.type === 'run' ? ['Deixar o app identificar'] : [])];
  ActionSheetIOS.showActionSheetWithOptions({ title: 'Que corrida foi essa?', options: opcoes, cancelButtonIndex: 0, userInterfaceStyle: 'dark' }, (i) => {
    if (i >= 1 && i <= CHAVES.length) escolherTipo(a.id, CHAVES[i - 1]);
    else if (i > CHAVES.length) deixarOApp(a.id);
  });
}

/** Cartão "Identificado como…" da tela do treino. `chave` muda quando chegam batimentos, para refazer a conta. */
export function TipoCard({ a, chave }: { a: Activity; chave: number }) {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const an = useMemo(() => analiseDe(a.id), [a.id, a.type, chave]);
  const daPessoa = a.tipo_por === 'pessoa';
  useEffect(() => {
    if (!daPessoa) guardarTipo(a.id, an?.tipo ?? null);
  }, [a.id, an, daPessoa]);
  if (a.type !== 'run' && a.type !== 'treadmill') return null;
  const tipo = daPessoa ? a.tipo : an?.tipo;
  if (!tipo) {
    // sem GPS (esteira) ou curta demais: a pessoa diz, se quiser
    if (a.type !== 'treadmill') return null;
    return (
      <Pressable onPress={() => mudar(a)}>
        <Card style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text style={{ color: C.white, fontWeight: '700' }}>Que corrida foi essa?</Text>
          <Text style={{ color: C.neon, fontWeight: '700' }}>Escolher</Text>
        </Card>
      </Pressable>
    );
  }
  const t = TIPOS[tipo];
  const max = Math.max(0.1, ...(an?.barras ?? []).map((b) => b.v));
  return (
    <Card style={{ gap: 14 }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <View style={{ gap: 2, flex: 1 }}>
          <Text style={{ color: C.muted, fontSize: 13 }}>{daPessoa ? 'Você marcou como' : 'Identificado como'}</Text>
          <Text style={{ color: t.cor, fontWeight: '800', fontSize: 21 }}>{t.nome}</Text>
        </View>
        <Text style={{ color: C.neon, fontWeight: '700', padding: 8 }} onPress={() => mudar(a)}>
          Mudar
        </Text>
      </Row>
      {an?.barras.length ? (
        <Row style={{ height: 74, gap: 2, alignItems: 'flex-end' }} >
          {an.barras.map((b, i) => (
            <View key={i} style={{ flex: 1, height: Math.max(4, (b.v / max) * 74), borderRadius: 3, backgroundColor: tipo === 'tiros' && an.tipo === 'tiros' ? (b.forte ? t.cor : TIPOS.leve.cor) : t.cor }} />
          ))}
        </Row>
      ) : null}
      <Text style={{ color: C.white, fontSize: 14 }}>{!daPessoa || an?.tipo === tipo ? an?.motivo : t.dica}</Text>
    </Card>
  );
}
