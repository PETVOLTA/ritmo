// Ações da Academia usadas em mais de uma tela.
import { router } from 'expo-router';
import { Alert } from 'react-native';

import { getSessao, historico, iniciarSessao, setSessao, ultimaVez, type Ficha } from '@/lib/academia';
import { emitDataChange } from '@/lib/db';

/** Começa o treino da ficha (com a carga da última vez). Ficha vazia abre o editor. */
export function comecarFicha(f: Ficha) {
  if (!f.items.length) {
    router.push(`/academia/ficha/${f.id}`);
    return;
  }
  const go = () => {
    const hist = historico();
    setSessao(iniciarSessao(f, (name) => ultimaVez(hist, name)?.series.map((s) => ({ ...s, done: false })) ?? null));
    emitDataChange();
    router.push('/academia/treino');
  };
  if (getSessao())
    Alert.alert('Já tem um treino em andamento', 'Começar este descarta o treino atual.', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Começar mesmo assim', style: 'destructive', onPress: go },
    ]);
  else go();
}
