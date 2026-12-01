// Exportar GPX (para Strava/Garmin ou backup) e backup completo em JSON.
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

import { exportAll, getActivity, getHeartRate, getTrack, importAll } from './db';
import type { Activity, TrackPoint } from './types';

const esc = (s: string) => s.replace(/[<>&'"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' })[c]!);

export function buildGpx(a: Activity, track: TrackPoint[], hr: [number, number][]): string {
  const hrAt = (ts: number) => {
    if (!hr.length) return null;
    let best = hr[0];
    for (const s of hr) if (Math.abs(s[0] - ts) < Math.abs(best[0] - ts)) best = s;
    return Math.abs(best[0] - ts) < 30000 ? best[1] : null;
  };
  const gpxType = a.type === 'ride' ? 'cycling' : a.type === 'walk' ? 'walking' : a.type === 'hike' ? 'hiking' : 'running';
  const segs = new Map<number, TrackPoint[]>();
  for (const p of track) {
    if (!segs.has(p[5])) segs.set(p[5], []);
    segs.get(p[5])!.push(p);
  }
  const trkseg = [...segs.values()]
    .map(
      (pts) =>
        `<trkseg>\n${pts
          .map((p) => {
            const bpm = hrAt(p[0]);
            const ext = bpm ? `<extensions><gpxtpx:TrackPointExtension><gpxtpx:hr>${bpm}</gpxtpx:hr></gpxtpx:TrackPointExtension></extensions>` : '';
            const ele = p[3] != null ? `<ele>${p[3].toFixed(1)}</ele>` : '';
            return `<trkpt lat="${p[1]}" lon="${p[2]}">${ele}<time>${new Date(p[0]).toISOString()}</time>${ext}</trkpt>`;
          })
          .join('\n')}\n</trkseg>`,
    )
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="Ritmo" xmlns="http://www.topografix.com/GPX/1/1" xmlns:gpxtpx="http://www.garmin.com/xmlschemas/TrackPointExtension/v1">
<metadata><time>${new Date(a.start_ts).toISOString()}</time></metadata>
<trk><name>${esc(a.title)}</name><type>${gpxType}</type>
${trkseg}
</trk>
</gpx>`;
}

export async function shareGpx(id: number) {
  const a = getActivity(id);
  if (!a) return;
  const gpx = buildGpx(a, getTrack(id), getHeartRate(id));
  const name = `ritmo-${new Date(a.start_ts).toISOString().slice(0, 10)}-${id}.gpx`;
  const f = new File(Paths.cache, name);
  if (f.exists) f.delete();
  f.create();
  f.write(gpx);
  await Sharing.shareAsync(f.uri, { mimeType: 'application/gpx+xml', UTI: 'com.topografix.gpx', dialogTitle: 'Exportar GPX' });
}

export async function shareBackup() {
  const data = exportAll();
  const name = `ritmo-backup-${new Date().toISOString().slice(0, 10)}.json`;
  const f = new File(Paths.cache, name);
  if (f.exists) f.delete();
  f.create();
  f.write(JSON.stringify(data));
  await Sharing.shareAsync(f.uri, { mimeType: 'application/json', UTI: 'public.json', dialogTitle: 'Salvar backup' });
}

export async function pickAndRestoreBackup(): Promise<number | null> {
  const res = await File.pickFileAsync({ mimeTypes: ['application/json', 'public.json', '*/*'] });
  if (res.canceled) return null;
  const text = await res.result.text();
  const data = JSON.parse(text);
  importAll(data);
  return Array.isArray(data.activities) ? data.activities.length : 0;
}
