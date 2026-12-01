// O import abaixo registra a tarefa de GPS em segundo plano — precisa acontecer logo na abertura do app.
import { restoreIfNeeded } from '@/lib/recorder';

import { DarkTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';

import { C } from '@/lib/theme';

SplashScreen.preventAutoHideAsync().catch(() => {});

const theme = {
  ...DarkTheme,
  colors: { ...DarkTheme.colors, background: C.bg, card: C.bg, primary: C.neon, text: C.white, border: C.graphite },
};

export default function RootLayout() {
  useEffect(() => {
    void restoreIfNeeded();
    SplashScreen.hideAsync().catch(() => {});
  }, []);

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
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="activity/[id]" options={{ title: '' }} />
        <Stack.Screen name="save" options={{ title: 'Salvar atividade', presentation: 'fullScreenModal', gestureEnabled: false }} />
        <Stack.Screen name="share/[id]" options={{ title: 'Compartilhar', presentation: 'modal' }} />
        <Stack.Screen name="edit/[id]" options={{ title: 'Editar atividade', presentation: 'modal' }} />
        <Stack.Screen name="manual" options={{ title: 'Atividade manual', presentation: 'modal' }} />
        <Stack.Screen name="gear" options={{ title: 'Equipamentos' }} />
        <Stack.Screen name="goals" options={{ title: 'Metas' }} />
        <Stack.Screen name="records" options={{ title: 'Recordes pessoais' }} />
      </Stack>
    </ThemeProvider>
  );
}
