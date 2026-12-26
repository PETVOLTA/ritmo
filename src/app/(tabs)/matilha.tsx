// Aba Matilha: feed dos amigos + atalhos para X1, Território e Caçada 100 m.
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Text } from '@/components/Text';
import { FeedCard } from '@/components/social';
import { Button, Empty, Icon } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { feed, type FeedItem, syncPending } from '@/lib/social';
import { C, F, R, S } from '@/lib/theme';

const SHORTCUTS = [
  { icon: 'person.2.fill', label: 'Atletas', href: '/social/atletas' },
  { icon: 'figure.run.square.stack.fill', label: 'X1', href: '/social/x1' },
  { icon: 'crown.fill', label: 'Território', href: '/social/territorio' },
  { icon: 'bolt.fill', label: 'Caçada 100 m', href: '/social/cacada' },
] as const;

export default function Matilha() {
  const insets = useSafeAreaInsets();
  const { session, enabled } = useAuth();
  const [items, setItems] = useState<FeedItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [more, setMore] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      await syncPending();
      const list = await feed();
      setItems(list);
      setMore(list.length === 20);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      if (session) void load();
    }, [session, load]),
  );

  const loadMore = async () => {
    if (!more || loading || !items.length) return;
    const list = await feed(items[items.length - 1].start_ts).catch(() => []);
    setItems((x) => [...x, ...list]);
    setMore(list.length === 20);
  };

  if (!enabled || !session) {
    return (
      <View style={{ flex: 1, backgroundColor: C.bg, justifyContent: 'center' }}>
        <Empty icon="person.3.fill" title="Entre na sua conta" text="A Matilha precisa de login para você seguir amigos e ver os treinos deles." />
      </View>
    );
  }

  return (
    <FlatList
      contentInsetAdjustmentBehavior="never"
      style={{ flex: 1, backgroundColor: C.bg }}
      contentContainerStyle={{ padding: S.md, paddingTop: insets.top + S.md, gap: S.md, paddingBottom: 140 }}
      data={items}
      keyExtractor={(i) => i.id}
      refreshControl={<RefreshControl refreshing={loading && items.length > 0} onRefresh={load} tintColor={C.neon} />}
      onEndReached={loadMore}
      onEndReachedThreshold={0.5}
      ListHeaderComponent={
        <View style={{ gap: S.md }}>
          <Text style={[F.title, { color: C.white, fontSize: 30 }]}>Matilha</Text>
          <View style={{ flexDirection: 'row', gap: S.sm }}>
            {SHORTCUTS.map((s) => (
              <Pressable
                key={s.href}
                onPress={() => router.push(s.href)}
                style={({ pressed }) => ({ flex: 1, backgroundColor: C.card, borderRadius: R.md, paddingVertical: 14, alignItems: 'center', gap: 6, opacity: pressed ? 0.8 : 1 })}>
                <Icon name={s.icon} size={24} color={C.neon} />
                <Text style={{ color: C.white, fontWeight: '800', fontSize: 12 }} numberOfLines={1} adjustsFontSizeToFit>
                  {s.label}
                </Text>
              </Pressable>
            ))}
          </View>
          {error ? <Text style={{ color: C.danger }}>{`Não deu para carregar: ${error}`}</Text> : null}
        </View>
      }
      renderItem={({ item }) => <FeedCard item={item} />}
      ListEmptyComponent={
        loading ? (
          <ActivityIndicator color={C.neon} style={{ marginTop: 40 }} />
        ) : (
          <View style={{ gap: S.md }}>
            <Empty icon="pawprint.fill" title="Sua matilha está vazia" text="Siga seus amigos para ver os treinos deles aqui, dar uivos e comentar." />
            <Button title="Encontrar atletas" icon="magnifyingglass" onPress={() => router.push('/social/atletas')} />
          </View>
        )
      }
    />
  );
}
