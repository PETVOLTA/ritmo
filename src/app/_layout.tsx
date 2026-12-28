// O import abaixo registra a tarefa de GPS em segundo plano — precisa acontecer logo na abertura do app.
import { restoreIfNeeded } from '@/lib/recorder';
import { consertarTempos } from '@/lib/repair';

import { BarlowCondensed_800ExtraBold_Italic, BarlowCondensed_900Black_Italic } from '@expo-google-fonts/barlow-condensed';
import { RussoOne_400Regular, useFonts } from '@expo-google-fonts/russo-one';
import * as Linking from 'expo-linking';
import { DarkTheme, router, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { Alert, AppState } from 'react-native';

import { authErrorMessage, handleAuthLink, profileComplete, useAuth } from '@/lib/auth';
import { getProfile, kvGet, kvSet, migrateEfforts } from '@/lib/db';
import { garminStatus, importGarmin, setConnected } from '@/lib/garmin';
import { APP_FONTS, FONT_BOLD, FONT_SEMI } from '@/lib/fonts';
import { GPX_MSG, importGpxFile, isGpxUrl } from '@/lib/gpx-import';
import { importPolar, polarStatus, setPolarConnected } from '@/lib/polar';
import { backfillRecentHeartRate, importWatchWorkouts } from '@/lib/health';
import { acharCodigo } from '@/lib/plano-link';
import { syncActivity, syncPending } from '@/lib/social';
import { amazfitStatus, buscarResultadosAmazfit, enviarTreinosAmazfit } from '@/lib/amazfit';
import { importZepp, setZeppConnected, zeppStatus } from '@/lib/zepp';
import { identificarTreinos } from '@/lib/tipo-db';
import { C } from '@/lib/theme';
import { iniciarDemo } from './demo';
import { useData } from '@/lib/useData';
import { syncWatchPlans } from '@/lib/watch-sync';

SplashScreen.preventAutoHideAsync().catch(() => {});

const theme = {
  ...DarkTheme,
  colors: { ...DarkTheme.colors, background: C.bg, card: C.bg, primary: C.neon, text: C.white, border: C.graphite },
};

let lastBackfill = 0;
/** Completa sozinho os batimentos de treinos recentes (relógios como o Haylou mandam a FC para o Saúde depois). */
function backfillHeartRate() {
  if (!getProfile().healthConnected || Date.now() - lastBackfill < 30_000) return;
  lastBackfill = Date.now();
  void backfillRecentHeartRate().then((ids) => {
    for (const id of ids) void syncActivity(id).catch(() => null);
  });
}

let lastImport = 0;
function importFromWatch() {
  backfillHeartRate();
  if (!getProfile().healthConnected || Date.now() - lastImport < 2 * 60_000) return;
  lastImport = Date.now();
  // na primeira vez traz todo o histórico do app Saúde; depois só os últimos 30 dias
  const full = !kvGet('watchFullImportDone', false);
  void importWatchWorkouts(full ? 3650 : 30).then((r) => {
    if (full && r.found >= 0) kvSet('watchFullImportDone', true);
    if (r.added || r.updated) syncCloud();
  });
}
function syncCloud() {
  void syncPending().catch(() => null);
  // Garmin: confere se está conectado (pode ter sido em outro aparelho) e puxa os treinos novos
  void (async () => {
    const st = await garminStatus();
    setConnected(st.connected);
    if (st.connected) await importGarmin();
  })().catch(() => null);
  // Polar: mesma coisa
  void (async () => {
    const st = await polarStatus();
    setPolarConnected(st.connected);
    if (st.connected) await importPolar();
  })().catch(() => null);
  // Amazfit (Zepp): mesma coisa
  void (async () => {
    const st = await zeppStatus();
    if (!st) return;
    setZeppConnected(st.connected);
    if (st.connected) await importZepp();
  })()
    .catch(() => null)
    // depois dos treinos: página do relógio (manda os montados e junta o tempo de cada etapa)
    .then(async () => {
      await amazfitStatus();
      await enviarTreinosAmazfit();
      await buscarResultadosAmazfit();
    })
    .catch(() => null);
}

export default function RootLayout() {
  const [fontsLoaded] = useFonts({ ...APP_FONTS, RussoOne_400Regular, BarlowCondensed_900Black_Italic, BarlowCondensed_800ExtraBold_Italic });
  const { session, loaded, enabled, recovering } = useAuth();
  const profile = useData(getProfile);

  const authed = !enabled || !!session;
  const needsOnboarding = authed && enabled && !recovering && !profileComplete(profile);
  const ready = fontsLoaded && loaded;
  const uid = session?.user.id;
  const [gpxUrl, setGpxUrl] = useState<string | null>(null);
  const [treinoUrl, setTreinoUrl] = useState<string | null>(null);
  useEffect(() => {
    if (uid) syncCloud();
    const t = setTimeout(() => void consertarTempos().catch(() => {}).then(identificarTreinos).catch(() => {}), 4000);
    return () => clearTimeout(t);
  }, [uid]);

  useEffect(() => {
    void restoreIfNeeded();
    syncWatchPlans(); // treinos montados → Apple Watch
    setTimeout(() => {
      try {
        migrateEfforts();
      } catch {
        // não impede o app de abrir
      }
    }, 1500);
    importFromWatch();
    const sub = AppState.addEventListener('change', (s) => {
      if (s !== 'active') return;
      importFromWatch();
      syncCloud();
      setTimeout(() => void identificarTreinos().catch(() => {}), 8000); // treinos que acabaram de chegar do relógio
    });
    // link do e-mail de "esqueci minha senha"
    const onUrl = async (url: string | null) => {
      if (!url) return;
      if (url.startsWith('flowritmo://importar')) {
        setTreinoUrl(acharCodigo(url)); // abre assim que a pessoa estiver logada
        return;
      }
      if (isGpxUrl(url)) {
        setGpxUrl(url); // importa assim que o app terminar de abrir (e a pessoa estiver logada)
        return;
      }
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

  const canImport = ready && authed && !needsOnboarding && !recovering;
  useEffect(() => {
    if (!treinoUrl || !canImport) return;
    const t = setTimeout(() => {
      setTreinoUrl(null);
      router.push({ pathname: '/importar', params: { c: treinoUrl } });
    }, 600);
    return () => clearTimeout(t);
  }, [treinoUrl, canImport]);
  useEffect(() => {
    if (!gpxUrl || !canImport) return;
    const t = setTimeout(() => {
      setGpxUrl(null);
      void importGpxFile(gpxUrl)
        .then((r) => {
          router.push(`/activity/${r.id}`);
          Alert.alert(...GPX_MSG[r.result]);
        })
        .catch((e) => Alert.alert('Não deu para importar', String((e as Error)?.message ?? e)));
    }, 400);
    return () => clearTimeout(t);
  }, [gpxUrl, canImport]);

  useEffect(() => {
    if (ready) SplashScreen.hideAsync().catch(() => {});
    if (ready) iniciarDemo();
  }, [ready]);

  if (!ready) return null;

  return (
    <ThemeProvider value={theme}>
      <StatusBar style="light" />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: C.bg },
          headerTintColor: C.neon,
          headerTitleStyle: { color: C.white, fontFamily: FONT_BOLD },
          headerBackTitleStyle: { fontFamily: FONT_SEMI },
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
          <Stack.Screen name="share/treino/[id]" options={{ title: 'Compartilhar treino', presentation: 'modal' }} />
          <Stack.Screen name="edit/[id]" options={{ title: 'Editar atividade', presentation: 'modal' }} />
          <Stack.Screen name="manual" options={{ title: 'Atividade manual', presentation: 'modal' }} />
          <Stack.Screen name="gear" options={{ title: 'Equipamentos' }} />
          <Stack.Screen name="goals" options={{ title: 'Metas' }} />
          <Stack.Screen name="metabolismo" options={{ title: 'Metabolismo e calorias' }} />
          <Stack.Screen name="relogios" options={{ title: 'Escolha seu relógio' }} />
          <Stack.Screen name="amazfit" options={{ title: 'Treinos no Amazfit' }} />
          <Stack.Screen name="records" options={{ title: 'Recordes pessoais' }} />
          <Stack.Screen name="mapa/[id]" options={{ title: 'Mapa', presentation: 'fullScreenModal' }} />
          <Stack.Screen name="social/atletas" options={{ title: 'Atletas' }} />
          <Stack.Screen name="social/atleta/[id]" options={{ title: '' }} />
          <Stack.Screen name="social/treino/[id]" options={{ title: '' }} />
          <Stack.Screen name="social/x1/index" options={{ title: 'X1' }} />
          <Stack.Screen name="social/x1/novo" options={{ title: 'Novo X1', presentation: 'modal' }} />
          <Stack.Screen name="social/x1/[id]" options={{ title: 'X1' }} />
          <Stack.Screen name="social/territorio/index" options={{ title: 'Território' }} />
          <Stack.Screen name="social/territorio/novo" options={{ title: 'Desenhar trajeto', presentation: 'fullScreenModal' }} />
          <Stack.Screen name="social/territorio/[id]" options={{ title: '' }} />
          <Stack.Screen name="social/cacada" options={{ title: 'Caçada 100 m' }} />
          <Stack.Screen name="privacidade" options={{ title: 'Privacidade' }} />
          <Stack.Screen name="treinos/index" options={{ title: 'Treinos guiados' }} />
          <Stack.Screen name="treinos/[id]" options={{ title: 'Treino', presentation: 'modal' }} />
          <Stack.Screen name="aquecimento" options={{ title: 'Aquecimento', presentation: 'modal' }} />
          <Stack.Screen name="importar" options={{ title: 'Importar treino', presentation: 'modal' }} />
          <Stack.Screen name="academia/enviar" options={{ title: 'Enviar treino' }} />
          <Stack.Screen name="progresso" options={{ title: 'Progresso' }} />
          <Stack.Screen name="perfil" options={{ title: 'Perfil' }} />
          <Stack.Screen name="nutricao/adicionar" options={{ title: 'Adicionar' }} />
          <Stack.Screen name="nutricao/alimento" options={{ title: '' }} />
          <Stack.Screen name="nutricao/novo" options={{ title: 'Digitar alimento' }} />
          <Stack.Screen name="nutricao/codigo" options={{ title: 'Código de barras' }} />
          <Stack.Screen name="nutricao/refeicao" options={{ title: '' }} />
          <Stack.Screen name="nutricao/nivel" options={{ title: '' }} />
          <Stack.Screen name="nutricao/objetivo" options={{ title: '' }} />
          <Stack.Screen name="nutricao/metas" options={{ title: 'Minhas metas' }} />
          <Stack.Screen name="nutricao/calorias" options={{ title: 'Meta de calorias' }} />
          <Stack.Screen name="nutricao/divisao" options={{ title: 'Divisão dos macros' }} />
          <Stack.Screen name="nutricao/editar" options={{ title: 'Editar metas' }} />
          <Stack.Screen name="academia/ficha/[id]" options={{ title: 'Ficha', presentation: 'modal' }} />
          <Stack.Screen name="academia/wod/[id]" options={{ title: 'WOD', presentation: 'modal' }} />
          <Stack.Screen name="pesado" options={{ title: 'x', presentation: 'modal' }} />
          <Stack.Screen name="academia/cross" options={{ title: 'Cross', presentation: 'modal' }} />
          <Stack.Screen name="academia/treino" options={{ title: 'Treino', presentation: 'modal' }} />
        </Stack.Protected>

        <Stack.Protected guard={authed && recovering}>
          <Stack.Screen name="nova-senha" options={{ title: 'Nova senha', presentation: 'modal' }} />
        </Stack.Protected>
      </Stack>
    </ThemeProvider>
  );
}
