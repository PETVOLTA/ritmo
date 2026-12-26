import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, KeyboardAvoidingView, ScrollView } from 'react-native';

import { Text } from '@/components/Text';
import { Button, Field, Icon } from '@/components/ui';
import { authErrorMessage, sendPasswordReset } from '@/lib/auth';
import { C, F, S } from '@/lib/theme';

export default function Esqueci() {
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  const onSend = async () => {
    if (!email.includes('@')) return Alert.alert('E-mail', 'Digite o e-mail da sua conta.');
    setBusy(true);
    try {
      await sendPasswordReset(email);
      setSent(true);
    } catch (e) {
      Alert.alert('Não foi possível enviar', authErrorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: C.bg }}>
      <ScrollView contentContainerStyle={{ padding: S.lg, gap: S.lg }} keyboardShouldPersistTaps="handled">
        {sent ? (
          <>
            <Icon name="envelope.badge.fill" size={56} color={C.neon} />
            <Text style={[F.title, { color: C.white }]}>Confira seu e-mail</Text>
            <Text style={[F.body, { color: C.muted, lineHeight: 22 }]}>
              Enviamos um link para {email.trim()}. Abra o e-mail aqui no iPhone e toque no link: o FLOWRITMO abre direto na tela de criar a senha nova.
            </Text>
            <Text style={[F.body, { color: C.muted }]}>Não chegou? Veja a caixa de spam.</Text>
            <Button title="Voltar para o login" variant="secondary" onPress={() => router.back()} />
          </>
        ) : (
          <>
            <Text style={[F.body, { color: C.muted, lineHeight: 22 }]}>
              Digite o e-mail da sua conta. Vamos mandar um link para você criar uma senha nova.
            </Text>
            <Field label="E-mail" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" textContentType="emailAddress" />
            <Button title={busy ? 'Enviando…' : 'Enviar link'} onPress={onSend} disabled={busy} />
          </>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
