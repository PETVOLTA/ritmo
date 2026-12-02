import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, KeyboardAvoidingView, ScrollView, Text } from 'react-native';

import { Wordmark } from '@/components/Brand';
import { Button, Field } from '@/components/ui';
import { authErrorMessage, signUp } from '@/lib/auth';
import { C, F, S } from '@/lib/theme';

export default function Cadastro() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [password2, setPassword2] = useState('');
  const [busy, setBusy] = useState(false);

  const onSubmit = async () => {
    if (name.trim().length < 2) return Alert.alert('Seu nome', 'Digite seu nome.');
    if (!email.includes('@')) return Alert.alert('E-mail', 'Digite um e-mail válido.');
    if (password.length < 6) return Alert.alert('Senha', 'A senha precisa ter pelo menos 6 caracteres.');
    if (password !== password2) return Alert.alert('Senha', 'As duas senhas não são iguais.');
    setBusy(true);
    try {
      const needsConfirm = await signUp(name, email, password);
      if (needsConfirm) {
        Alert.alert('Confirme seu e-mail', `Enviamos um link para ${email.trim()}. Toque nele e depois volte aqui para entrar.`, [
          { text: 'Ok', onPress: () => router.back() },
        ]);
      }
    } catch (e) {
      Alert.alert('Não foi possível criar a conta', authErrorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: C.bg }}>
      <ScrollView contentContainerStyle={{ padding: S.lg, gap: S.lg }} keyboardShouldPersistTaps="handled">
        <Wordmark size={30} />
        <Text style={[F.body, { color: C.muted, marginTop: -8 }]}>Crie sua conta para entrar na matilha.</Text>
        <Field label="Nome" value={name} onChangeText={setName} autoComplete="name" textContentType="name" />
        <Field label="E-mail" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" textContentType="emailAddress" />
        <Field label="Senha" value={password} onChangeText={setPassword} secureTextEntry autoComplete="new-password" textContentType="newPassword" />
        <Field label="Repita a senha" value={password2} onChangeText={setPassword2} secureTextEntry autoComplete="new-password" textContentType="newPassword" />
        <Button title={busy ? 'Criando…' : 'Criar conta'} onPress={onSubmit} disabled={busy} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
