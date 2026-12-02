// O import abaixo registra a tarefa de GPS em segundo plano — precisa acontecer logo na abertura do app.
import { restoreIfNeeded } from '@/lib/recorder';

import { RussoOne_400Regular, useFonts } from '@expo-google-fonts/russo-one';
import * as Linking from 'expo-linking';
import { DarkTheme, router, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { Alert, AppState } from 'react-native';

import { authErrorMessage, handleAuthLink, profileComplete, useAuth } from '@/lib/auth';
import { getProfile } from '@/lib/db';
import { importWatchWorkouts } from '@/lib/health';
import { C } from '@/lib/theme';
import { useData } from '@/lib/useData';

SplashScreen.preventAutoHideAsync().catch(() => {});

const theme = {
  ...DarkTheme,
  colors: { ...DarkTheme.colors, background: C.bg, card: C.bg, primary: C.neon, text: C.white, border: C.graphite },
};

let lastImport = 0;
function importFromWatch() {
  if (!getProfile().healthConnected || Date.now() - lastImport < 10 * 60_000) return;
  lastImport = Date.now();
  void importWatchWorkouts(30);
}

export default function RootLayout() {
  const [fontsLoaded] = useFonts({ RussoOne_400Regular });
  const { session, loaded, enabled, recovering } = useAuth();
  const profile = useData(getProfile);

  const authed = !enabled || !!session;
  const needsOnboarding = authed && enabled && !recovering && !profileComplete(profile);
  const ready = fontsLoaded && loaded;

  useEffect(() => {
    void restoreIfNeeded();
    importFromWatch();
    const sub = AppState.addEventListener('change', (s) => s === 'active' && importFromWatch());
    // link do e-mail de "esqueci minha senha"
    const onUrl = async (url: string | null) => {
      if (!url) return;
      try {
        if (await handleAuthLink(url)) router.push('/nova-senha');
      } catch (e) {
        Alert.alert('Link expirado', `O link de troca de senha expirou ou já foi usado. Peça outro em "Esqueci minha senha". (${authErrorMessage(e)})`);
      }
    };
    void Linking.getInitialURL().then(onUrl);
    const linkSub = Linking.addEventListener('url', (e) => void onUrl(e.url));
    return () => {
      sub.remove();
      linkSub.remove();
    };
  }, []);

  useEffect(() => {
    if (ready) SplashScreen.hideAsync().catch(() => {});
  }, [ready]);

  if (!ready) return null;

  return (
    <ThemeProvider value={theme}>
      <StatusBar style="light" />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: C.bg },
          headerTintColor: C.neon,
          headerTitleStyle: { color: C.white, fontWeight: '800' },
          headerShadowVisible: false,
          headerBackTitle: 'Voltar',
          contentStyle: { backgroundColor: C.bg },
          animation: 'default',
        }}>
        <Stack.Protected guard={!authed}>
          <Stack.Screen name="(auth)/login" options={{ headerShown: false }} />
          <Stack.Screen name="(auth)/cadastro" options={{ title: 'Criar conta' }} />
          <Stack.Screen name="(auth)/esqueci" options={{ title: 'Esqueci minha senha' }} />
        </Stack.Protected>

        <Stack.Protected guard={needsOnboarding}>
          <Stack.Screen name="onboarding" options={{ title: 'Seu perfil', headerBackVisible: false, gestureEnabled: false }} />
        </Stack.Protected>

        <Stack.Protected guard={authed && !needsOnboarding}>
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="activity/[id]" options={{ title: '' }} />
          <Stack.Screen name="save" options={{ title: 'Salvar atividade', presentation: 'fullScreenModal', gestureEnabled: false }} />
          <Stack.Screen name="share/[id]" options={{ title: 'Compartilhar', presentation: 'modal' }} />
          <Stack.Screen name="edit/[id]" options={{ title: 'Editar atividade', presentation: 'modal' }} />
          <Stack.Screen name="manual" options={{ title: 'Atividade manual', presentation: 'modal' }} />
          <Stack.Screen name="gear" options={{ title: 'Equipamentos' }} />
          <Stack.Screen name="goals" options={{ title: 'Metas' }} />
          <Stack.Screen name="records" options={{ title: 'Recordes pessoais' }} />
        </Stack.Protected>

        <Stack.Protected guard={authed && recovering}>
          <Stack.Screen name="nova-senha" options={{ title: 'Nova senha', presentation: 'modal' }} />
        </Stack.Protected>
      </Stack>
    </ThemeProvider>
  );
}
