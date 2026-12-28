// "Escolha seu relógio": passo a passo para cada marca mandar os treinos ao app Saúde (de onde o FLOWRITMO lê).
import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { Text } from '@/components/Text';
import { Card, Icon, Label } from '@/components/ui';
import { C, S } from '@/lib/theme';

type Marca = { key: string; nome: string; app: string; passos: string[]; mapa: boolean; obs?: string };

const MARCAS: Marca[] = [
  {
    key: 'apple',
    nome: 'Apple Watch',
    app: 'app FLOWRITMO no relógio',
    mapa: true,
    passos: [
      'No iPhone, abra o app Watch, desça até Apps Disponíveis e toque em Instalar ao lado do FLOWRITMO.',
      'No relógio, abra o FLOWRITMO, escolha Corrida, HYROX ou um dos seus treinos montados e aceite os pedidos de Saúde e localização. Não precisa levar o iPhone.',
      'No FLOWRITMO do iPhone, toque na sua foto no alto do Início (Perfil) → Conectar app Saúde (só na primeira vez).',
      'Depois do treino, abra o FLOWRITMO no iPhone: ele aparece em Início, com mapa e parciais.',
    ],
    obs: 'Se preferir o app Treino da Apple, também funciona: os treinos dele aparecem aqui sozinhos.',
  },
  {
    key: 'garmin',
    nome: 'Garmin',
    app: 'Garmin Connect',
    mapa: true,
    passos: [
      'Abra o Garmin Connect e vá em Mais (≡) → Configurações → Apps conectados.',
      'Escolha Apple Saúde e ligue Treinos (e, se aparecer, Rotas).',
      'Depois de cada treino, abra o Garmin Connect para o relógio sincronizar.',
    ],
    obs: 'Estamos pedindo à Garmin a conexão direta, que traz ainda mais detalhes (cadência, voltas).',
  },
  {
    key: 'amazfit',
    nome: 'Amazfit',
    app: 'Zepp',
    mapa: true,
    passos: [
      'Abra o app Saúde do iPhone e toque na sua foto (canto de cima).',
      'Toque em Apps → Zepp.',
      'Em "Permitir que o Zepp grave", ligue Treinos e Rotas.',
      'Depois de cada treino, abra o Zepp para o relógio sincronizar.',
    ],
    obs: 'O jeito mais fácil é Perfil → Conectar Amazfit (conexão direta com a Zepp). O caminho acima, pelo app Saúde, também funciona. Use o app Zepp, não o "Zepp Life".',
  },
  {
    key: 'polar',
    nome: 'Polar',
    app: 'Polar Flow',
    mapa: false,
    passos: [
      'Abra o Polar Flow → Mais (canto de baixo) → Configurações gerais.',
      'Ligue Apple Health, toque em ativar todas as categorias e depois em Permitir.',
      'Depois de cada treino, sincronize o relógio no Polar Flow.',
    ],
    obs: 'Pelo app Saúde a Polar não manda o mapa. Para ter o mapa, use Perfil → Conectar Polar (conexão direta com o Polar Flow).',
  },
  {
    key: 'huawei',
    nome: 'Huawei',
    app: 'Huawei Saúde',
    mapa: true,
    passos: [
      'Abra o Huawei Saúde → Eu → Privacidade / Gerenciamento de dados.',
      'Procure "Apple Saúde" (ou "Compartilhamento de dados") e ligue os treinos.',
      'Depois de cada treino, abra o Huawei Saúde para sincronizar.',
    ],
    obs: 'O nome do menu muda um pouco conforme a versão do app.',
  },
  {
    key: 'coros',
    nome: 'COROS',
    app: 'COROS',
    mapa: true,
    passos: ['Abra o app COROS → Perfil → Apps de terceiros (ou Configurações).', 'Escolha Apple Saúde e autorize os treinos.', 'Sincronize o relógio depois de cada treino.'],
  },
  {
    key: 'haylou',
    nome: 'Haylou',
    app: 'Haylou Fun',
    mapa: true,
    passos: [
      'No Haylou Fun, ative a sincronização com o app Saúde.',
      'Depois de cada treino, sincronize o relógio: a FC aparece na atividade.',
      'Para ter o mapa: abra o treino no Haylou Fun, exporte o GPX e escolha FLOWRITMO na lista de apps.',
    ],
    obs: 'O mapa é por treino, pelo arquivo GPX. Se o FLOWRITMO não aparecer na lista, salve o arquivo no app Arquivos e use Perfil → Importar arquivo GPX.',
  },
];

export default function Relogios() {
  const [aberto, setAberto] = useState<string | null>(null);
  return (
    <ScrollView style={{ flex: 1, backgroundColor: C.bg }} contentContainerStyle={{ padding: S.md, gap: S.md, paddingBottom: 60 }}>
      <Text style={{ color: C.muted, lineHeight: 20 }}>
        O FLOWRITMO lê os treinos do app Saúde do iPhone. Escolha o seu relógio e siga os passos uma vez — depois é automático. Para puxar os treinos antigos, use
        &quot;Importar todo o histórico dos relógios&quot; no Perfil.
      </Text>
      {MARCAS.map((m) => {
        const on = aberto === m.key;
        return (
          <Pressable key={m.key} onPress={() => setAberto(on ? null : m.key)}>
            <Card style={{ gap: S.sm, borderWidth: 1, borderColor: on ? C.neon : C.graphite }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <Icon name="applewatch" size={20} color={on ? C.neon : C.white} />
                <View style={{ flex: 1 }}>
                  <Text style={{ color: C.white, fontWeight: '800', fontSize: 17 }}>{m.nome}</Text>
                  <Text style={{ color: C.muted, fontSize: 13 }}>
                    pelo {m.app} · {m.mapa ? 'com mapa' : 'sem mapa'}
                  </Text>
                </View>
                <Icon name={on ? 'chevron.up' : 'chevron.down'} size={14} color={C.muted} />
              </View>
              {on ? (
                <View style={{ gap: 8 }}>
                  {m.passos.map((p, i) => (
                    <View key={i} style={{ flexDirection: 'row', gap: 10 }}>
                      <Text style={{ color: C.neon, fontWeight: '900', width: 18 }}>{i + 1}</Text>
                      <Text style={{ color: C.white, flex: 1, lineHeight: 20 }}>{p}</Text>
                    </View>
                  ))}
                  {m.obs ? (
                    <View style={{ gap: 2 }}>
                      <Label>Importante</Label>
                      <Text style={{ color: C.muted, fontSize: 13, lineHeight: 18 }}>{m.obs}</Text>
                    </View>
                  ) : null}
                </View>
              ) : null}
            </Card>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}
