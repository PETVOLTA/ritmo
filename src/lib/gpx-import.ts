// Importa um GPX (aberto pelo "Compartilhar" de outro app ou escolhido no Perfil).
import { File } from 'expo-file-system';

import { activitiesBetween, getProfile, getTrack, insertActivity, saveHeartRate, setTrack, updateActivity } from './db';
import { parseGpx, sameWorkout } from './gpx';
import { syncActivityHeartRate } from './health';
import { syncActivity } from './social';
import type { ActivityType } from './types';

export type GpxImport = { id: number; result: 'novo' | 'completado' | 'repetido' };

const TITLE: Partial<Record<ActivityType, string>> = { run: 'Corrida', walk: 'Caminhada', ride: 'Pedal', hike: 'Trilha' };

/** URL de arquivo .gpx que o iPhone entrega quando alguém escolhe "FLOWRITMO" no Compartilhar. */
export const isGpxUrl = (url: string | null | undefined): url is string => !!url && url.startsWith('file:') && /\.gpx$/i.test(url.split(/[?#]/)[0]);

export async function importGpxText(xml: string): Promise<GpxImport> {
  const g = parseGpx(xml, getProfile().weight);
  const DAY = 86400000;
  const same = activitiesBetween(g.start - DAY, g.end + DAY).filter((a) => sameWorkout(a, g));
  const withMap = same.find((a) => getTrack(a.id).length > 1);
  if (withMap) return { id: withMap.id, result: 'repetido' };

  const old = same[0];
  let id: number;
  if (old) {
    // já tinha vindo pelo Saúde sem mapa: completa o mesmo treino
    id = old.id;
    const type = old.type === 'workout' || old.type === 'treadmill' ? g.type : old.type;
    updateActivity(id, {
      type,
      manual: 0,
      preview: g.preview,
      elev_gain: g.elev,
      max_speed: g.maxSpeed,
      moving_time: Math.min(old.moving_time || g.moving, g.moving),
      ...(old.distance > 0 ? {} : { distance: g.distance }),
      // não foi gravado pelo app: não pode valer para Território/X1
      ...(!old.source || old.source === 'gps' || old.source === 'manual' ? { source: g.creator } : {}),
    });
    setTrack(id, g.track);
  } else {
    id = insertActivity(
      {
        type: g.type,
        title: `${TITLE[g.type] ?? 'Treino'} do relógio`,
        description: `Importado de ${g.creator}`,
        start_ts: g.start,
        end_ts: g.end,
        distance: g.distance,
        moving_time: g.moving,
        elapsed_time: g.elapsed,
        elev_gain: g.elev,
        max_speed: g.maxSpeed,
        calories: g.calories,
        gear_id: null,
        effort: null,
        photo_uri: null,
        avg_hr: null,
        max_hr: null,
        manual: 0,
        preview: g.preview,
        source: g.creator,
      },
      g.track,
    );
  }
  if (g.hr.length > 1) {
    if (!old?.avg_hr) saveHeartRate(id, g.hr);
  } else if (!old?.avg_hr && getProfile().healthConnected) {
    await syncActivityHeartRate(id, g.start, g.end).catch(() => 0);
  }
  void syncActivity(id).catch(() => null);
  return { id, result: old ? 'completado' : 'novo' };
}

export async function importGpxFile(uri: string): Promise<GpxImport> {
  const f = new File(uri);
  const res = await importGpxText(await f.text());
  // cópia que o iPhone deixou na caixa de entrada do app
  if (uri.includes('/Inbox/')) {
    try {
      f.delete();
    } catch {
      // sem problema se sobrar
    }
  }
  return res;
}

/** Botão do Perfil: escolhe o GPX no app Arquivos. null = cancelou. */
export async function pickGpx(): Promise<GpxImport | null> {
  const res = await File.pickFileAsync({ mimeTypes: ['*/*'] });
  if (res.canceled) return null;
  return importGpxText(await res.result.text());
}

export const GPX_MSG: Record<GpxImport['result'], [string, string]> = {
  novo: ['Treino importado!', 'O treino entrou com o mapa. Já dá para compartilhar no Chão 3D.'],
  completado: ['Mapa adicionado!', 'Este treino já estava no app sem mapa. Agora ele tem o trajeto.'],
  repetido: ['Este treino já tem mapa', 'Nada foi alterado.'],
};
