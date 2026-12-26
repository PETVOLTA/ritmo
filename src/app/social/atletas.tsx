// Buscar atletas, seguir e ver quem segue você.
import { useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, View } from 'react-native';

import { Text, TextInput } from '@/components/Text';
import { AthleteRow, FollowButton } from '@/components/social';
import { Chip } from '@/components/ui';
import { type Athlete, athletesByIds, followers, following, searchAthletes, useAsync } from '@/lib/social';
import { C, R, S } from '@/lib/theme';

type Tab = 'buscar' | 'seguindo' | 'seguidores';

export default function Atletas() {
  const [tab, setTab] = useState<Tab>('buscar');
  const [q, setQ] = useState('');
  const [term, setTerm] = useState('');
  useEffect(() => {
    const t = setTimeout(() => setTerm(q), 350);
    return () => clearTimeout(t);
  }, [q]);

  const mine = useAsync(() => following(), []);
  const list = useAsync<Athlete[]>(async () => {
    if (tab === 'buscar') return searchAthletes(term);
    const ids = tab === 'seguindo' ? await following() : await followers();
    return [...(await athletesByIds(ids)).values()];
  }, [tab, term]);
  const followingSet = new Set(mine.data ?? []);

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <View style={{ padding: S.md, gap: S.md }}>
        <View style={{ flexDirection: 'row', gap: S.sm }}>
          <Chip label="Buscar" icon="magnifyingglass" active={tab === 'buscar'} onPress={() => setTab('buscar')} />
          <Chip label="Seguindo" active={tab === 'seguindo'} onPress={() => setTab('seguindo')} />
          <Chip label="Seguidores" active={tab === 'seguidores'} onPress={() => setTab('seguidores')} />
        </View>
        {tab === 'buscar' ? (
          <TextInput
            value={q}
            onChangeText={setQ}
            placeholder="Nome ou @usuário"
            placeholderTextColor={C.muted}
            autoCapitalize="none"
            autoCorrect={false}
            style={{ backgroundColor: C.card, color: C.white, borderRadius: R.md, paddingHorizontal: 16, height: 52, fontSize: 17, borderWidth: 1, borderColor: C.graphite }}
          />
        ) : null}
      </View>
      <FlatList
        data={list.data ?? []}
        keyExtractor={(a) => a.id}
        contentContainerStyle={{ paddingHorizontal: S.md, paddingBottom: 60 }}
        renderItem={({ item }) => (
          <AthleteRow athlete={item} right={mine.data ? <FollowButton id={item.id} initial={followingSet.has(item.id)} onChange={() => mine.reload()} /> : null} />
        )}
        ListEmptyComponent={
          list.loading ? (
            <ActivityIndicator color={C.neon} style={{ marginTop: 30 }} />
          ) : (
            <Text style={{ color: C.muted, textAlign: 'center', marginTop: 30 }}>
              {tab === 'buscar' ? 'Ninguém encontrado. Chame seus amigos para o FLOWRITMO!' : tab === 'seguindo' ? 'Você ainda não segue ninguém.' : 'Ninguém segue você ainda.'}
            </Text>
          )
        }
      />
    </View>
  );
}
