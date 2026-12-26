// Tela aberta pelo link do e-mail de "esqueci minha senha".
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, KeyboardAvoidingView, ScrollView } from 'react-native';
import * as Linking from 'expo-linking';

import { Text } from '@/components/Text';
import { Button, Field } from '@/components/ui';
import { authErrorMessage, handleAuthLink, updatePassword, useAuth } from '@/lib/auth';
import { C, F, S } from '@/lib/theme';

export default function NovaSenha() {
  const params = useLocalSearchParams();
  const { session } = useAuth();
  const [password, setPassword] = useState('');
  const [password2, setPassword2] = useState('');
  const [busy, setBusy] = useState(false);
  const [linkError, setLinkError] = useState<string | null>(null);

  useEffect(() => {
    // o token pode vir no próprio link que abriu o app
    void (async () => {
      const url = await Linking.getInitialURL();
      try {
        if (url) await handleAuthLink(url);
        else if (params.code) await handleAuthLink(`flowritmo://nova-senha?code=${params.code}`);
      } catch (e) {
        setLinkError(authErrorMessage(e));
      }
    })();
  }, [params.code]);

  const onSave = async () => {
    if (password.length < 6) return Alert.alert('Senha', 'A senha precisa ter pelo menos 6 caracteres.');
    if (password !== password2) return Alert.alert('Senha', 'As duas senhas não são iguais.');
    setBusy(true);
    try {
      await updatePassword(password);
      Alert.alert('Senha alterada', 'Pronto! Sua senha nova já está valendo.', [{ text: 'Ok', onPress: () => router.replace('/') }]);
    } catch (e) {
      Alert.alert('Não foi possível trocar a senha', authErrorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: C.bg }}>
      <ScrollView contentContainerStyle={{ padding: S.lg, gap: S.lg }} keyboardShouldPersistTaps="handled">
        <Text style={[F.title, { color: C.white }]}>Crie sua senha nova</Text>
        {linkError ? <Text style={{ color: C.danger }}>{`O link expirou ou já foi usado. Peça outro em "Esqueci minha senha". (${linkError})`}</Text> : null}
        {!session && !linkError ? <Text style={{ color: C.muted }}>Validando o link…</Text> : null}
        <Field label="Senha nova" value={password} onChangeText={setPassword} secureTextEntry autoComplete="new-password" textContentType="newPassword" />
        <Field label="Repita a senha" value={password2} onChangeText={setPassword2} secureTextEntry autoComplete="new-password" textContentType="newPassword" />
        <Button title={busy ? 'Salvando…' : 'Salvar senha'} onPress={onSave} disabled={busy || !session} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
