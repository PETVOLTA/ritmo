// Denunciar e bloquear (Matilha). Exigência da Apple para apps com conteúdo criado por usuários.
import { Alert } from 'react-native';

import { block, report, REPORT_REASONS } from '@/lib/social';

type Target = { type: 'activity' | 'comment' | 'athlete'; id: string; userId: string | null };

/** Pergunta o motivo e envia a denúncia. O conteúdo some para quem denunciou. */
export function askReport(t: Target, onDone?: () => void) {
  const label = t.type === 'activity' ? 'este treino' : t.type === 'comment' ? 'este comentário' : 'este atleta';
  Alert.alert(`Denunciar ${label}`, 'Qual o motivo? A equipe do FLOWRITMO analisa em até 24 horas.', [
    ...REPORT_REASONS.map((r) => ({
      text: r,
      onPress: async () => {
        try {
          await report(t.type, t.id, t.userId, r);
          Alert.alert('Denúncia enviada', 'Obrigado! Vamos analisar em até 24 horas. Esse conteúdo não aparece mais para você.');
          onDone?.();
        } catch (e) {
          Alert.alert('Não foi possível denunciar', (e as Error).message);
        }
      },
    })),
    { text: 'Cancelar', style: 'cancel' as const },
  ]);
}

/** Confirma e bloqueia: os treinos e comentários da pessoa somem e ninguém segue mais ninguém. */
export function askBlock(userId: string, name: string, onDone?: () => void) {
  Alert.alert(`Bloquear ${name}?`, 'Os treinos e comentários dessa pessoa somem para você, e vocês deixam de se seguir. Dá para desbloquear depois no perfil dela.', [
    { text: 'Cancelar', style: 'cancel' },
    {
      text: 'Bloquear',
      style: 'destructive',
      onPress: async () => {
        try {
          await block(userId);
          onDone?.();
        } catch (e) {
          Alert.alert('Não foi possível bloquear', (e as Error).message);
        }
      },
    },
  ]);
}
