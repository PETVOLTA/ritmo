// Leitura da frequência cardíaca do app Saúde (onde o Haylou Fun grava os dados do relógio).
// Tudo protegido com try/catch: se a permissão do Saúde não vier na instalação, o app segue funcionando sem FC.
import * as HealthKit from '@kingstinct/react-native-healthkit';
import { Platform } from 'react-native';

import { getProfile, saveHeartRate, saveProfile } from './db';

function lib(): typeof HealthKit | null {
  return Platform.OS === 'ios' ? HealthKit : null;
}

const READ = ['HKQuantityTypeIdentifierHeartRate'] as const;
let authorized = false;

export async function healthAvailable(): Promise<boolean> {
  try {
    const h = lib();
    return !!h && (await h.isHealthDataAvailable());
  } catch {
    return false;
  }
}

export async function connectHealth(): Promise<boolean> {
  try {
    const h = lib();
    if (!h || !(await h.isHealthDataAvailable())) return false;
    await h.requestAuthorization({ toRead: READ });
    authorized = true;
    saveProfile({ healthConnected: true });
    return true;
  } catch {
    return false;
  }
}

/** Busca as amostras de FC entre o início e o fim do treino. Retorna [timestamp ms, bpm][]. */
export async function fetchHeartRate(startTs: number, endTs: number): Promise<[number, number][]> {
  const h = lib();
  if (!h || !getProfile().healthConnected) return [];
  try {
    if (!authorized) {
      await h.requestAuthorization({ toRead: READ });
      authorized = true;
    }
    const samples = await h.queryQuantitySamples('HKQuantityTypeIdentifierHeartRate', {
      limit: 0,
      ascending: true,
      unit: 'count/min',
      filter: { date: { startDate: new Date(startTs - 60_000), endDate: new Date(endTs + 60_000) } },
    });
    return samples
      .map((s) => [new Date(s.startDate).getTime(), Math.round(s.quantity)] as [number, number])
      .filter(([t, bpm]) => t >= startTs - 60_000 && t <= endTs + 60_000 && bpm > 30 && bpm < 240);
  } catch {
    return [];
  }
}

/** Busca e salva a FC de uma atividade. Retorna quantas amostras encontrou. */
export async function syncActivityHeartRate(id: number, startTs: number, endTs: number): Promise<number> {
  const s = await fetchHeartRate(startTs, endTs);
  if (s.length) saveHeartRate(id, s);
  return s.length;
}
