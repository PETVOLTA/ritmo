import { Image } from 'expo-image';
import { Link } from 'expo-router';
import { useState } from 'react';
import { Alert, KeyboardAvoidingView, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Text } from '@/components/Text';
import { Wordmark } from '@/components/Brand';
import { Button, Field } from '@/components/ui';
import { authErrorMessage, signIn } from '@/lib/auth';
import { C, F, S } from '@/lib/theme';

export default function Login() {
  const insets = useSafeAreaInsets();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);

  const onLogin = async () => {
    if (!email.includes('@') || password.length < 6) {
      Alert.alert('Confira os dados', 'Digite seu e-mail e a senha (mínimo 6 caracteres).');
      return;
    }
    setBusy(true);
    try {
      await signIn(email, password);
    } catch (e) {
      Alert.alert('Não foi possível entrar', authErrorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: C.bg }}>
      <ScrollView
        contentContainerStyle={{ flexGrow: 1, padding: S.lg, paddingTop: insets.top + S.xl, gap: S.lg, justifyContent: 'center' }}
        keyboardShouldPersistTaps="handled">
        <View style={{ alignItems: 'center', gap: S.md, marginBottom: S.lg }}>
          <Image source={require('../../../assets/images/wolf.png')} style={{ width: 150, height: 144 }} contentFit="contain" />
          <Wordmark size={40} />
          <Text style={[F.body, { color: C.muted }]}>Corra com a matilha.</Text>
        </View>

        <Field label="E-mail" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" textContentType="emailAddress" />
        <Field label="Senha" value={password} onChangeText={setPassword} secureTextEntry autoComplete="password" textContentType="password" />

        <Button title={busy ? 'Entrando…' : 'Entrar'} onPress={onLogin} disabled={busy} />

        <Link href="/esqueci" style={{ alignSelf: 'center', padding: S.sm }}>
          <Text style={{ color: C.neon, fontWeight: '700', fontSize: 15 }}>Esqueci minha senha</Text>
        </Link>

        <View style={{ height: 1, backgroundColor: C.graphite, marginVertical: S.sm }} />

        <Link href="/cadastro" asChild>
          <Button title="Criar conta" variant="ghost" onPress={() => {}} />
        </Link>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
