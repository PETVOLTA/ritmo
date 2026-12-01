import { defaultGearFor, getProfile, type NewActivity } from './db';
import { cumulative, elevationGain, estimateCalories, maxSpeed, movingTime, previewCoords } from './geo';
import type { ActivityType, TrackPoint } from './types';

/** Monta a atividade a partir dos pontos gravados. */
export function buildFromTrack(
  points: TrackPoint[],
  type: ActivityType,
  startTs: number,
  endTs: number,
  activeSeconds: number,
): Omit<NewActivity, 'title' | 'description'> {
  const profile = getProfile();
  const c = cumulative(points, type);
  const distance = c.dist[c.dist.length - 1] ?? 0;
  const hasGps = points.length > 1;
  const moving = hasGps ? Math.min(activeSeconds, Math.max(movingTime(points, type), 1)) : activeSeconds;
  return {
    type,
    start_ts: startTs,
    end_ts: endTs,
    distance,
    moving_time: moving,
    elapsed_time: (endTs - startTs) / 1000,
    elev_gain: hasGps ? elevationGain(points) : 0,
    max_speed: hasGps ? maxSpeed(points, type) : 0,
    calories: estimateCalories(type, distance, moving, profile.weight),
    gear_id: defaultGearFor(type === 'ride' ? 'bike' : 'shoe'),
    effort: null,
    photo_uri: null,
    avg_hr: null,
    max_hr: null,
    manual: 0,
    preview: hasGps ? JSON.stringify(previewCoords(points)) : null,
  };
}
