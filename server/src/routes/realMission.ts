import { Router, Request, Response } from 'express';
import {
  MISSIONS,
  MissionConfig,
  MissionDayObservation,
  fetchMissionSeries,
  // Legacy exports still used by /meta
  MISSION_START,
  MISSION_LANDING,
  MISSION_CRUISE_DAYS,
} from '../adapters/realMission';

const router = Router();

// Per-mission cache: each key is the mission key ('mars' | 'moon' | 'jupiter')
const seriesCache = new Map<string, Record<string, MissionDayObservation[]>>();
const fetchPromises = new Map<string, Promise<Record<string, MissionDayObservation[]>>>();

async function getSeries(mission: MissionConfig): Promise<Record<string, MissionDayObservation[]>> {
  if (seriesCache.has(mission.key)) return seriesCache.get(mission.key)!;
  if (!fetchPromises.has(mission.key)) {
    const p = fetchMissionSeries(mission).then((series) => {
      seriesCache.set(mission.key, series);
      fetchPromises.delete(mission.key);
      return series;
    });
    fetchPromises.set(mission.key, p);
  }
  return fetchPromises.get(mission.key)!;
}

/** GET /api/real-mission/meta — mission date range info (backwards compat, Mars 2020) */
router.get('/meta', (_req: Request, res: Response) => {
  res.json({
    missionStart: MISSION_START,
    missionLanding: MISSION_LANDING,
    cruiseDays: MISSION_CRUISE_DAYS,
  });
});

/**
 * GET /api/real-mission/info?mission=<key>
 * Returns metadata for a specific mission (name, spacecraft, date range, cruise days).
 * mission defaults to 'mars' for backwards compatibility.
 */
router.get('/info', (req: Request, res: Response) => {
  const key = (typeof req.query.mission === 'string' ? req.query.mission : 'mars').toLowerCase();
  const mission = MISSIONS[key];
  if (!mission) {
    res.status(400).json({ error: `Unknown mission key: "${key}". Valid keys: ${Object.keys(MISSIONS).join(', ')}` });
    return;
  }
  res.json({
    key:         mission.key,
    name:        mission.name,
    spacecraft:  mission.spacecraft,
    startDate:   mission.startTime.replace(/'/g, '').slice(0, 10),
    stopDate:    mission.stopTime.replace(/'/g, '').slice(0, 10),
    cruiseDays:  mission.cruiseDays,
    targets:     mission.targets.map((t) => t.name),
  });
});

/**
 * GET /api/real-mission/day/:day?mission=<key>
 * Returns planet observations for cruise day N (1-indexed) of the given mission.
 * mission defaults to 'mars' for backwards compatibility.
 */
router.get('/day/:day', async (req: Request, res: Response) => {
  const key = (typeof req.query.mission === 'string' ? req.query.mission : 'mars').toLowerCase();
  const mission = MISSIONS[key];
  if (!mission) {
    res.status(400).json({ error: `Unknown mission key: "${key}". Valid keys: ${Object.keys(MISSIONS).join(', ')}` });
    return;
  }

  const day = Number(req.params.day);
  if (!Number.isInteger(day) || day < 1 || day > mission.cruiseDays) {
    res.status(400).json({
      error: `day must be an integer between 1 and ${mission.cruiseDays} for mission "${key}"`,
    });
    return;
  }

  try {
    const series = await getSeries(mission);

    // Compute the calendar date for this cruise day (day 1 = launch day)
    const launchDate = mission.startTime.replace(/'/g, '').slice(0, 10);
    const targetDate = new Date(launchDate);
    targetDate.setUTCDate(targetDate.getUTCDate() + (day - 1));
    const dateStr = targetDate.toISOString().slice(0, 10);

    const observations: Record<string, MissionDayObservation | null> = {};
    for (const [name, rows] of Object.entries(series)) {
      observations[name] = rows.find((r) => r.date === dateStr) ?? null;
    }

    res.json({ day, date: dateStr, observations });
  } catch (err) {
    console.error(`[RealMission:${key}] Failed to serve day ${day}:`, err);
    res.status(502).json({ error: 'Failed to load real mission data' });
  }
});

export default router;
